import { Box, Eye, EyeOff, Map as MapIcon, Pause, Play as PlayIcon, RotateCcw, Split } from 'lucide-react'
import { Suspense, lazy, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { BallMarker } from '../../components/BallMarker/BallMarker'
import { Field } from '../../components/Field/Field'
import { useZoom } from '../../components/Field/useZoom'
import { ZoomButtons } from '../../components/Field/ZoomButtons'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { nearestMarker } from '../../components/PlayerMarker/nearestMarker'
import { PlayerPaths } from '../../components/PlayerPaths/PlayerPaths'
import { ZoneBubble } from '../../components/ZoneBubble/ZoneBubble'
import { viewAround } from '../../engine/coords'
import { playersToWatch } from '../../engine/facts'
import { jobOf, positionName } from '../../engine/jobs'
import type { Matchup } from '../../engine/matchup'
import { withOptions } from '../../engine/options'
import { zonesOf } from '../../engine/zones'
import { useMyPosition } from '../../store/myPosition'
import type { Play, Player } from '../../types/play'
import { usePlayback } from './usePlayback'
import styles from './PlayViewer.module.css'

// 3D is a big download, so it waits until someone wants it.
const Stage = lazy(() => import('../../components/Stage/Stage'))

// How far a finger moves, in pixels, to turn the page, and to still count as a tap.
const SWIPE = 60
const TAP = 10
// Yards kept clear above the players for the result.
const RESULT_ROOM = 4

type PlayViewerProps = {
  play: Play
  // The same play, run against an opponent. It replaces whoever was drawn there.
  matchup?: Matchup
  // What happened, shown over the field.
  result?: ReactNode
  // Chooses the opponent.
  picker?: ReactNode
  startsPlaying?: boolean
  // Start with both sides on the field.
  showBothSides?: boolean
  // Swiping the field turns the page.
  onTurn?: (by: 1 | -1) => void
}

export function PlayViewer({
  play: drawn,
  matchup,
  result,
  picker,
  startsPlaying,
  showBothSides = false,
  onTurn,
}: PlayViewerProps) {
  // Against a defense, each option is taken when his read is there. Without one, the coach picks.
  const hasOptions = !matchup && drawn.players.some(({ option }) => option)
  const [isOption, setIsOption] = useState(false)
  const alone = useMemo(() => (hasOptions && isOption ? withOptions(drawn) : drawn), [hasOptions, isOption, drawn])
  const play = matchup?.play ?? alone
  const optioned = new Set(matchup?.optioned?.map(({ id }) => id.replace(/^vs-/, '')))
  const runs = (player: Player) => (matchup ? optioned.has(player.id) : isOption) ? 'option' as const : 'main' as const
  const ball = matchup?.ball
  const {
    time,
    isPlaying,
    isSlow,
    begin,
    duration,
    toggle,
    toggleSlow,
    restart,
    seek,
    registerMarker,
    ballMarker,
    progress,
    slider,
    clock,
  } = usePlayback(play, ball, startsPlaying)
  const watched = useMemo(() => playersToWatch(play), [play])
  // Only draw paths for the side being taught, so 22 players stay readable.
  const routeSide = play.category === 'defense' ? 'defense' : 'offense'
  const opponentSide = routeSide === 'defense' ? 'offense' : 'defense'
  const taught = play.players.filter((player) => player.side === routeSide)
  // Players to watch are drawn last, so nothing crosses over them.
  // An offense runs its play as drawn, so that's what is shown, not where it was stopped.
  const paths = routeSide === 'offense' ? drawn.players.filter(({ side }) => side === 'offense') : taught
  const routes = [...paths].sort(
    (a, b) => Number(watched.has(a.id)) - Number(watched.has(b.id)),
  )
  const [is3D, setIs3D] = useState(false)
  const opponents = play.players.filter((player) => player.side === opponentSide)
  const zones = useMemo(() => zonesOf(play), [play])
  const { mine, pick } = useMyPosition()
  const me = taught.find((player) => player.id === mine?.id && player.label === mine.label)
  const press = useRef<{ x: number; y: number }>(null)

  // A swipe turns the page. A tap on a player shows only that player's job.
  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const from = press.current
    press.current = null
    if (!from) return
    const dx = event.clientX - from.x
    const dy = event.clientY - from.y
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 2) {
      onTurn?.(dx < 0 ? 1 : -1)
      return
    }
    if (Math.hypot(dx, dy) > TAP) return
    const near = nearestMarker(event.currentTarget, taught, event.clientX, event.clientY)
    pick(near !== me ? near : undefined)
  }

  // A blitz needs an offense to rush. An offensive play starts on its own.
  const [showOpponents, setShowOpponents] = useState(
    showBothSides || matchup !== undefined || routeSide === 'defense',
  )

  // Fits both sides, so the view doesn't jump when one is hidden.
  const whole = useMemo(
    () => {
      const around = viewAround(
        [
          ...play.players.flatMap(({ start, path, motion }) => [start, ...path, ...(motion ? [motion] : [])]),
          // The edges of each zone, so no bubble is cut off. The view adds its own room at the sides.
          ...zones.flatMap(({ center, rx, ry }) => [
            { x: center.x - rx + 2.5, y: center.y + ry },
            { x: center.x + rx - 2.5, y: center.y + ry },
          ]),
        ],
        play.fieldWidth,
      )
      if (!matchup) return around
      return { ...around, y: around.y - RESULT_ROOM, height: around.height + RESULT_ROOM }
    },
    [play, matchup, zones],
  )
  const { area, view, isZoomed, canZoomIn, zoomBy } = useZoom(whole, {
    panWithOne: true,
    onTakeOver: () => (press.current = null),
  })

  function renderMarker(player: Player) {
    return (
      <PlayerMarker
        key={player.id}
        player={player}
        watch={watched.has(player.id)}
        // The other team stays bright: you need to see who you're up against.
        quiet={me !== undefined && player !== me && player.side === me.side}
        picked={player === me}
        ref={(element) => registerMarker(player.id, element)}
      />
    )
  }

  return (
    <section className={styles.viewer}>
      {is3D && (
        <div className={styles.stage}>
          <Suspense fallback={<p className={styles.loading}>Opening the stadium…</p>}>
            <Stage
              play={play}
              ball={ball}
              pass={matchup?.pass}
              time={time}
              subject={me?.id}
              routes={routes}
              zones={zones}
              watched={watched}
            >
              <div className={`${styles.captions} ${styles.beside}`}>
                {result && <p className={styles.caption}>{result}</p>}
              </div>
            </Stage>
          </Suspense>
        </div>
      )}
      {/* Kept while 3D is on, so it's in step when the coach comes back. */}
      <div
        ref={area}
        inert={is3D}
        className={`${styles.field} ${isZoomed ? styles.zoomed : ''}`}
        onPointerDown={(event) => (press.current = { x: event.clientX, y: event.clientY })}
        onPointerCancel={() => (press.current = null)}
        onPointerUp={handlePointerUp}
      >
        <div className={styles.captions}>
          {me && (
            <p className={`${styles.caption} ${styles.myJob}`}>
              <strong>{positionName(me, taught)}</strong> {jobOf(me, play)}
            </p>
          )}
          {result && (
            <p className={styles.caption} role="status">
              {result}
            </p>
          )}
        </div>
        <Field view={view} fieldWidth={play.fieldWidth}>
          {/* Under everything else. They come and go with the defense. */}
          {(routeSide === 'defense' || showOpponents) &&
            zones.map((zone) => (
              <ZoneBubble
                key={zone.playerId}
                zone={zone}
                picked={zone.playerId === me?.id}
                quiet={routeSide === 'defense' && me !== undefined && zone.playerId !== me.id}
              />
            ))}
          {routes.map((player) => (
            <PlayerPaths
              key={player.id}
              player={player}
              runs={runs(player)}
              watch={watched.has(player.id)}
              quiet={me !== undefined && player !== me}
            />
          ))}
          {/* Hidden, not removed, so they stay in step with the clock. */}
          <g className={styles.opponents} display={showOpponents ? undefined : 'none'}>
            {opponents.map(renderMarker)}
          </g>
          {taught.map(renderMarker)}
          {ball && (
            <BallMarker ref={ballMarker} start={ball.start} />
          )}
        </Field>
        {picker}
        <ZoomButtons isZoomed={isZoomed} canZoomIn={canZoomIn} zoomBy={zoomBy} />
      </div>
      {hasOptions && (
        <button type="button" className={styles.option} aria-pressed={isOption} onClick={() => setIsOption(!isOption)}>
          <Split size={18} aria-hidden /> {isOption ? 'Option' : 'First read'}
        </button>
      )}
      <button type="button" className={styles.dimension} onClick={() => setIs3D(!is3D)}>
        {is3D ? <MapIcon size={18} aria-hidden /> : <Box size={18} aria-hidden />}
        {is3D ? 'Overhead' : 'View in 3D'}
      </button>

      <div className={`night ${styles.dock}`}>
        <div className={styles.timeline}>
          <span className={styles.time}>
            <span ref={clock}>{begin.toFixed(1).replace('-', '−')}</span> / {duration.toFixed(1)}s
          </span>
          <div className={styles.track}>
            <div className={styles.rail}>
              <div ref={progress} className={styles.progress} />
            </div>
            <input
              ref={slider}
              className={styles.slider}
              type="range"
              aria-label="Seconds after the snap"
              min={begin}
              max={duration}
              step={0.01}
              defaultValue={begin}
              disabled={duration === 0}
              onChange={(event) => seek(event.target.valueAsNumber)}
            />
          </div>
          <button
            type="button"
            className={styles.speed}
            aria-label="Half speed"
            aria-pressed={isSlow}
            onClick={toggleSlow}
          >
            ½ speed
          </button>
        </div>

        <div className={styles.controls}>
          <button type="button" className={styles.side} onClick={restart}>
            <RotateCcw size={20} aria-hidden />
            Restart
          </button>
          <button
            type="button"
            className={styles.play}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            onClick={toggle}
          >
            {isPlaying ? (
              <Pause size={26} fill="currentColor" aria-hidden />
            ) : (
              <PlayIcon className={styles.playIcon} size={26} fill="currentColor" aria-hidden />
            )}
          </button>
          {opponents.length > 0 && (
            <button
              type="button"
              className={styles.side}
              onClick={() => setShowOpponents(!showOpponents)}
            >
              {showOpponents ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
              {showOpponents ? 'Hide' : 'Show'} {opponentSide}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
