import { Box, Crosshair, Eye, EyeOff, Map as MapIcon, Pause, Play as PlayIcon, RotateCcw, Split } from 'lucide-react'
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { BallMarker } from '../../components/BallMarker/BallMarker'
import { Field } from '../../components/Field/Field'
import { useZoom } from '../../components/Field/useZoom'
import { ZoomButtons } from '../../components/Field/ZoomButtons'
import { FieldNote } from '../../components/FieldNote/FieldNote'
import { KickPath } from '../../components/KickPath/KickPath'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { nearestMarker } from '../../components/PlayerMarker/nearestMarker'
import { PlayerPaths } from '../../components/PlayerPaths/PlayerPaths'
import { ReadBadge } from '../../components/ReadBadge/ReadBadge'
import { SpeedPicker } from '../../components/SpeedPicker/SpeedPicker'
import { ZoneBubble } from '../../components/ZoneBubble/ZoneBubble'
import { toSvg, viewAround } from '../../engine/coords'
import { taughtSide } from '../../engine/draft'
import { playersToWatch } from '../../engine/facts'
import { jobOf, positionName } from '../../engine/jobs'
import { isOffTee } from '../../engine/kicks'
import { isRushing, techniquesOf, withLineWork } from '../../engine/line'
import { isRun, runAlone, type Matchup } from '../../engine/matchup'
import { withOptions } from '../../engine/options'
import { zonesOf } from '../../engine/zones'
import { useMyPosition } from '../../store/myPosition'
import { useSpeed } from '../../store/speed'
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
// How far from the middle still counts as the line, in yards, and room for the words.
const TRENCH = 10
const TAG_ROOM = 3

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
  // On his own, a lineman gets something to do. Against an opponent, he has someone to block.
  const isRunning = useMemo(() => (matchup ? matchup.outcome?.type === 'run' || isRun(matchup.play) : isRun(alone)), [matchup, alone])
  // With nobody to play against, a pass still goes to whoever the coach picked.
  const shown = useMemo(() => matchup ?? runAlone(alone), [matchup, alone])
  const play = useMemo(() => shown?.play ?? withLineWork(alone, isRunning), [shown, alone, isRunning])
  const [isLine, setIsLine] = useState(false)
  const techniques = useMemo(() => {
    const names = techniquesOf(play, isRunning)
    if (!matchup || alone.category !== 'offense') return names
    // Blockers get pushed around in a matchup, but they're still doing what was drawn.
    return new Map([...names, ...techniquesOf({ ...alone, players: alone.players.filter(({ side }) => side === 'offense') }, isRunning)])
  }, [play, isRunning, matchup, alone])
  const optioned = new Set(matchup?.optioned?.map(({ id }) => id.replace(/^vs-/, '')))
  const runs = (player: Player) => (matchup ? optioned.has(player.id) : isOption) ? 'option' as const : 'main' as const
  const ball = shown?.ball
  const speed = useSpeed((state) => state.speed)
  const [is3D, setIs3D] = useState(false)
  const {
    time,
    isPlaying,
    begin,
    duration,
    toggle,
    replay,
    restart,
    seek,
    registerMarker,
    ballMarker,
    progress,
    slider,
    clock,
  } = usePlayback(play, ball, startsPlaying, { speed, isCovered: is3D })
  const watched = useMemo(() => playersToWatch(play), [play])
  const kicker = drawn.players.find(({ id }) => id === drawn.kick?.by)
  // Only draw paths for the side being taught, so 22 players stay readable.
  const routeSide = taughtSide(play)
  const opponentSide = routeSide === 'defense' ? 'offense' : 'defense'
  const taught = play.players.filter((player) => player.side === routeSide)
  // Players to watch are drawn last, so nothing crosses over them.
  // An offense runs its play as drawn, so that's what is shown, not where it was stopped.
  const paths = routeSide === 'offense' ? drawn.players.filter(({ side }) => side === 'offense') : taught
  const routes = [...paths].sort(
    (a, b) => Number(watched.has(a.id)) - Number(watched.has(b.id)),
  )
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
    showBothSides || matchup !== undefined || play.category === 'special-teams' || routeSide === 'defense',
  )

  // Fits both sides, so the view doesn't jump when one is hidden.
  const whole = useMemo(
    () => {
      const around = viewAround(
        [
          ...play.players.flatMap(({ start, path, motion }) => [start, ...path, ...(motion ? [motion] : [])]),
          ...(drawn.notes ?? []),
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
    [play, matchup, zones, drawn.notes],
  )
  // Just the two lines and whoever they're after.
  const trench = useMemo(() => {
    const middle = (play.fieldWidth ?? 53.3) / 2
    const spots = play.players
      .filter((player) => player.group === 'OL' || player.group === 'DL' || player.group === 'QB' || isRushing(player, play))
      .map(({ start }) => start)
      .filter(({ x }) => Math.abs(x - middle) < TRENCH)
    const ys = [-6, 2, ...spots.map(({ y }) => y)]
    const half = Math.max(7.5, ...spots.map(({ x }) => Math.abs(x - middle) + 2.5))
    const [front, back] = [Math.max(...ys) + TAG_ROOM, Math.min(...ys) - TAG_ROOM]
    return { x: middle - half, y: toSvg({ x: 0, y: front }).y, width: half * 2, height: front - back }
  }, [play])
  const { area, view, isZoomed, canZoomIn, zoomBy } = useZoom(isLine ? trench : whole, {
    panWithOne: true,
    onTakeOver: () => (press.current = null),
  })

  const inTrench = (player: Player) => techniques.has(player.id) || player.group === 'QB' || player.id === play.ballCarrier

  // Slow while the line is up close, then back to how it was. Picking a speed there keeps it.
  useEffect(() => {
    if (!isLine) return
    const { speed: before, setSpeed } = useSpeed.getState()
    const slow = Math.min(before, 0.5)
    setSpeed(slow)
    return () => {
      if (useSpeed.getState().speed === slow) setSpeed(before)
    }
  }, [isLine])

  // Up close and slow, since it's over in two seconds.
  function watchLine() {
    setIs3D(false)
    setIsLine(!isLine)
    if (isLine) return
    setShowOpponents(true)
    replay()
  }

  function renderMarker(player: Player) {
    return (
      <PlayerMarker
        key={player.id}
        player={player}
        watch={watched.has(player.id)}
        // The other team stays bright: you need to see who you're up against.
        quiet={isLine ? !inTrench(player) : me !== undefined && player !== me && player.side === me.side}
        tag={isLine ? techniques.get(player.id) : undefined}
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
              pass={shown?.pass}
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
        style={is3D ? { visibility: 'hidden' } : undefined}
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
          {isLine && !matchup && opponents.length === 0 && (
            <p className={styles.caption}>Pick {opponentSide === 'defense' ? 'a defense' : 'an offense'} to see who blocks who.</p>
          )}
          {result && (
            <p className={styles.caption} role="status">
              {result}
            </p>
          )}
        </div>
        <Field
          view={view}
          fieldWidth={play.fieldWidth}
          over={
            <>
              {/* Hidden, not removed, so they stay in step with the clock. */}
              <g className={styles.opponents} display={showOpponents ? undefined : 'none'}>
                {opponents.map(renderMarker)}
              </g>
              {drawn.kick && !isLine && kicker && <KickPath from={kicker.start} kick={drawn.kick} quiet={me !== undefined} />}
              {taught.map(renderMarker)}
              {ball && <BallMarker ref={ballMarker} start={ball.start} />}
            </>
          }
        >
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
              quiet={isLine ? player.pathType !== 'block' && !inTrench(player) : me !== undefined && player !== me}
            />
          ))}
          {!matchup && !isLine &&
            alone.players.map((player) => {
              const { id, start, path } = player
              const number = (play.reads?.indexOf(id) ?? -1) + 1 || undefined
              const hot = id === play.hotReceiver
              const target = id === play.passTo
              return (number || hot || target) && path.length > 1 && <ReadBadge key={id} start={start} path={path} number={number} hot={hot} target={target} quiet={me !== undefined && player !== me} />
            })}
          {!isLine && drawn.notes?.map((note) => <FieldNote key={note.id} note={note} />)}
        </Field>
        {picker}
        <ZoomButtons isZoomed={isZoomed} canZoomIn={canZoomIn} zoomBy={zoomBy} />
      </div>
      {hasOptions && (
        <button type="button" className={styles.option} aria-pressed={isOption} onClick={() => setIsOption(!isOption)}>
          <Split size={18} aria-hidden /> {isOption ? 'Secondary' : 'Primary'}
        </button>
      )}
      {/* Nobody blocks at the line on a kickoff. */}
      {!is3D && !(play.kick && isOffTee(play.kick)) && (
        <button type="button" className={styles.lineView} aria-pressed={isLine} onClick={watchLine}>
          <Crosshair size={18} aria-hidden /> {isLine ? 'Whole field' : 'Watch the line'}
        </button>
      )}
      <button type="button" className={styles.dimension} onClick={() => setIs3D(!is3D)}>
        {is3D ? <MapIcon size={18} aria-hidden /> : <Box size={18} aria-hidden />}
        {is3D ? 'Overhead' : 'View in 3D'}
      </button>

      <div className={styles.dock}>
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
          <SpeedPicker />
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
            data-sound={isPlaying ? undefined : 'whistle'}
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
