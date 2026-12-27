import type { Ref } from 'react'
import { toTransform } from '../../engine/coords'
import type { Player } from '../../types/play'
import styles from './PlayerMarker.module.css'

type PlayerMarkerProps = {
  player: Pick<Player, 'id' | 'label' | 'side' | 'start'>
  // Drawn in the highlight color.
  watch?: boolean
  // Someone else's position is being studied.
  quiet?: boolean
  // This one is.
  picked?: boolean
  // The viewer moves the marker through this ref on every frame.
  ref?: Ref<SVGGElement>
}

export function PlayerMarker({ player, watch = false, quiet = false, picked = false, ref }: PlayerMarkerProps) {
  const isOffense = player.side === 'offense'
  return (
    <g ref={ref} data-player={player.id} transform={toTransform(player.start)}>
      <g className={quiet ? styles.quiet : undefined}>
        {picked && <circle className={styles.ring} r={1.5} />}
        {isOffense ? (
          <circle className={`${styles.offense} ${watch ? styles.watch : ''}`} r={0.86} />
        ) : (
          <path className={`${styles.defense} ${watch ? styles.watch : ''}`} d="M-0.6 -0.6 L0.6 0.6 M0.6 -0.6 L-0.6 0.6" />
        )}
        <text className={`${styles.label} ${watch && isOffense ? styles.onWatch : ''}`} y={isOffense ? 0 : -1.5}>
          {player.label}
        </text>
      </g>
    </g>
  )
}
