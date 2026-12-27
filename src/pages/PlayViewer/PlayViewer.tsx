import { Eye, EyeOff, Pause, Play as PlayIcon, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Field } from '../../components/Field/Field'
import { PlayInfo } from '../../components/PlayInfo/PlayInfo'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { Route } from '../../components/Route/Route'
import { viewAround } from '../../engine/coords'
import type { Play, Player } from '../../types/play'
import { usePlayback } from './usePlayback'
import styles from './PlayViewer.module.css'

type PlayViewerProps = {
  play: Play
  // Start with both sides on the field.
  showBothSides?: boolean
}

export function PlayViewer({ play, showBothSides = false }: PlayViewerProps) {
  const { isPlaying, toggle, restart, registerMarker, progress } = usePlayback(play)
  // Only draw paths for the side being taught, so 22 players stay readable.
  const routeSide = play.category === 'defense' ? 'defense' : 'offense'
  const opponentSide = routeSide === 'defense' ? 'offense' : 'defense'
  const taught = play.players.filter((player) => player.side === routeSide)
  // The hot route is drawn last, so nothing crosses over it.
  const routes = [...taught].sort(
    (a, b) => Number(a.id === play.hotReceiver) - Number(b.id === play.hotReceiver),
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
        hot={player.id === play.hotReceiver}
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
      <div className={styles.field}>
        <Field view={view}>
          {routes.map((player) => (
            <Route key={player.id} path={player.path} type={player.pathType} hot={player.id === play.hotReceiver} />
          ))}
          {/* Hidden, not removed, so they stay in step with the clock. */}
          <g className={styles.opponents} display={showOpponents ? undefined : 'none'}>{opponents.map(renderMarker)}</g>
          {taught.map(renderMarker)}
        </Field>
      </div>
      <div className={styles.track}>
        <div ref={progress} className={styles.progress} />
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
    </section>
  )
}
