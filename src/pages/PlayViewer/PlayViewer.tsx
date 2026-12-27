import { Eye, EyeOff, Pause, Play as PlayIcon, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Field } from '../../components/Field/Field'
import { PlayFacts } from '../../components/PlayFacts/PlayFacts'
import { PlayInfo } from '../../components/PlayInfo/PlayInfo'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { Route } from '../../components/Route/Route'
import { viewAround } from '../../engine/coords'
import { playersToWatch } from '../../engine/facts'
import type { Play, Player } from '../../types/play'
import { usePlayback } from './usePlayback'
import styles from './PlayViewer.module.css'

type PlayViewerProps = {
  play: Play
  // Start with both sides on the field.
  showBothSides?: boolean
}

export function PlayViewer({ play, showBothSides = false }: PlayViewerProps) {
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
  // A blitz needs an offense to rush. An offensive play starts on its own.
  const [showOpponents, setShowOpponents] = useState(
    showBothSides || routeSide === 'defense',
  )

  // Fits both sides, so the view doesn't jump when one is hidden.
  const view = useMemo(
    () => viewAround(play.players.flatMap(({ start, path }) => [start, ...path])),
    [play],
  )

  function renderMarker(player: Player) {
    return (
      <PlayerMarker
        key={player.id}
        player={player}
        watch={watched.has(player.id)}
        ref={(element) => registerMarker(player.id, element)}
      />
    )
  }

  return (
    <section className={styles.viewer}>
      {/* On wider screens this is in the header instead. */}
      <div className={styles.info}>
        <PlayInfo play={play} />
      </div>
      <div className={styles.facts}>
        <PlayFacts play={play} />
      </div>
      <div className={styles.field}>
        <Field view={view}>
          {routes.map((player) => (
            <Route
              key={player.id}
              path={player.path}
              type={player.pathType}
              watch={watched.has(player.id)}
            />
          ))}
          {/* Hidden, not removed, so they stay in step with the clock. */}
          <g className={styles.opponents} display={showOpponents ? undefined : 'none'}>{opponents.map(renderMarker)}</g>
          {taught.map(renderMarker)}
        </Field>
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
