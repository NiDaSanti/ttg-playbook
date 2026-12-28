import { Eye, EyeOff, Pause, Play as PlayIcon, RotateCcw } from 'lucide-react'
import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Field } from '../../components/Field/Field'
import { useZoom } from '../../components/Field/useZoom'
import { ZoomButtons } from '../../components/Field/ZoomButtons'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { Route } from '../../components/Route/Route'
import { ZoneBubble } from '../../components/ZoneBubble/ZoneBubble'
import { toTransform, viewAround } from '../../engine/coords'
import { playersToWatch } from '../../engine/facts'
import { jobOf, positionName } from '../../engine/jobs'
import type { Matchup } from '../../engine/matchup'
import { zonesOf } from '../../engine/zones'
import { useMyPosition } from '../../store/myPosition'
import type { Play, Player } from '../../types/play'
import { usePlayback } from './usePlayback'
import styles from './PlayViewer.module.css'

// How far a finger moves, in pixels, to turn the page, and to still count as a tap.
const SWIPE = 60
const TAP = 10
// How close a tap must be to a player, in pixels.
const REACH = 28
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
  const play = matchup?.play ?? drawn
  const ball = matchup?.ball
  const {
    isPlaying,
    isSlow,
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
    // Players move, so look at where each one is on screen right now.
    const near = taught
      .map((player) => {
        const marker = event.currentTarget.querySelector(`[data-player="${CSS.escape(player.id)}"]`)
        const box = marker?.getBoundingClientRect()
        const distance = box
          ? Math.hypot(
              event.clientX - box.x - box.width / 2,
              event.clientY - box.y - box.height / 2,
            )
          : Infinity
        return { player, distance }
      })
      .sort((a, b) => a.distance - b.distance)[0]
    pick(near && near.distance < REACH && near.player !== me ? near.player : undefined)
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
          ...play.players.flatMap(({ start, path }) => [start, ...path]),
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
      <div
        ref={area}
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
            <Route
              key={player.id}
              path={player.path}
              type={player.pathType}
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
            <g ref={ballMarker} data-ball transform={toTransform(ball.start)}>
              <ellipse className={styles.ballShadow} cx={0.14} cy={0.2} rx={0.62} ry={0.36} />
              <path className={styles.ball} d="M-0.7 0 Q-0.36 -0.42 0 -0.42 Q0.36 -0.42 0.7 0 Q0.36 0.42 0 0.42 Q-0.36 0.42 -0.7 0 Z" />
              <path className={styles.laces} d="M-0.42 -0.29 V0.29 M0.42 -0.29 V0.29 M-0.22 -0.08 H0.22 M-0.14 -0.17 V0.01 M0 -0.17 V0.01 M0.14 -0.17 V0.01" />
            </g>
          )}
        </Field>
        {picker}
        <ZoomButtons isZoomed={isZoomed} canZoomIn={canZoomIn} zoomBy={zoomBy} />
      </div>

      <div className={`night ${styles.dock}`}>
        <div className={styles.timeline}>
          <span className={styles.time}>
            <span ref={clock}>0.0</span> / {duration.toFixed(1)}s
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
              min={0}
              max={duration}
              step={0.01}
              defaultValue={0}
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
