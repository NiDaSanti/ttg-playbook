import { useEffect, useRef } from 'react'
import { Field } from '../../components/Field/Field'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { Route } from '../../components/Route/Route'
import { toTransform } from '../../engine/coords'
import { playDuration, positionAt } from '../../engine/motion'
import type { Play } from '../../types/play'
import styles from './PlayViewer.module.css'

export function PlayViewer({ play }: { play: Play }) {
  const markers = useRef(new Map<string, SVGGElement>())
  const frame = useRef(0)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  function run() {
    cancelAnimationFrame(frame.current)
    const duration = playDuration(play)
    let snap: number | undefined

    // One clock for the whole play. Markers move through refs, so React
    // doesn't re-render on each frame.
    function tick(now: number) {
      snap ??= now
      const time = (now - snap) / 1000
      for (const player of play.players) {
        markers.current
          .get(player.id)
          ?.setAttribute('transform', toTransform(positionAt(player, time)))
      }
      if (time < duration) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  return (
    <section>
      <h2 className={styles.name}>{play.name}</h2>
      <Field>
        {play.players.map((player) => (
          <Route key={player.id} path={player.path} />
        ))}
        {play.players.map((player) => (
          <PlayerMarker
            key={player.id}
            player={player}
            ref={(element) => {
              if (!element) return
              const elements = markers.current
              elements.set(player.id, element)
              return () => {
                elements.delete(player.id)
              }
            }}
          />
        ))}
      </Field>
      <button type="button" className={styles.play} onClick={run}>
        Play
      </button>
    </section>
  )
}
