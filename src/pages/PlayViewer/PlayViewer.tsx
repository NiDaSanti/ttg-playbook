import { Eye, EyeOff, Pause, Play as PlayIcon, RotateCcw } from 'lucide-react'
import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { Field } from '../../components/Field/Field'
import { useZoom } from '../../components/Field/useZoom'
import { ZoomButtons } from '../../components/Field/ZoomButtons'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { Route } from '../../components/Route/Route'
import { viewAround } from '../../engine/coords'
import { playersToWatch } from '../../engine/facts'
import { jobOf, positionName } from '../../engine/jobs'
import { useMyPosition } from '../../store/myPosition'
import type { Play, Player } from '../../types/play'
import { usePlayback } from './usePlayback'
import styles from './PlayViewer.module.css'

// How far a finger moves, in pixels, to turn the page, and to still count as a tap.
const SWIPE = 60
const TAP = 10
// How close a tap must be to a player, in pixels.
const REACH = 28

type PlayViewerProps = {
  play: Play
  // Start with both sides on the field.
  showBothSides?: boolean
  // Swiping the field turns the page.
  onTurn?: (by: 1 | -1) => void
}

export function PlayViewer({ play, showBothSides = false, onTurn }: PlayViewerProps) {
  const {
    isPlaying,
    isSlow,
    duration,
    toggle,
    toggleSlow,
    restart,
    seek,
    registerMarker,
    progress,
    slider,
    clock,
  } = usePlayback(play)
  const watched = useMemo(() => playersToWatch(play), [play])
  // Only draw paths for the side being taught, so 22 players stay readable.
  const routeSide = play.category === 'defense' ? 'defense' : 'offense'
  const opponentSide = routeSide === 'defense' ? 'offense' : 'defense'
  const taught = play.players.filter((player) => player.side === routeSide)
  // Players to watch are drawn last, so nothing crosses over them.
  const routes = [...taught].sort(
    (a, b) => Number(watched.has(a.id)) - Number(watched.has(b.id)),
  )
  const opponents = play.players.filter((player) => player.side === opponentSide)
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
    showBothSides || routeSide === 'defense',
  )

  // Fits both sides, so the view doesn't jump when one is hidden.
  const whole = useMemo(
    () =>
      viewAround(
        play.players.flatMap(({ start, path }) => [start, ...path]),
        play.fieldWidth,
      ),
    [play],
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
        {me && (
          <p className={styles.caption}>
            <strong>{positionName(me, taught)}</strong> {jobOf(me, play)}
          </p>
        )}
        <Field view={view} fieldWidth={play.fieldWidth}>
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
        </Field>
        <ZoomButtons isZoomed={isZoomed} canZoomIn={canZoomIn} zoomBy={zoomBy} />
      </div>

      <div className={styles.dock}>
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
