import type { Ref } from 'react'
import { toTransform } from '../../engine/coords'
import type { Player } from '../../types/play'
import styles from './PlayerMarker.module.css'

type PlayerMarkerProps = {
  player: Pick<Player, 'id' | 'label' | 'side' | 'start'>
  // Lit up in the highlight color.
  watch?: boolean
  // Someone else's position is being studied.
  quiet?: boolean
  // This one is.
  picked?: boolean
  // What he's doing, written beside him.
  tag?: string
  // The viewer moves the marker through this ref on every frame.
  ref?: Ref<SVGGElement>
}

// A player from above, like a camera over the field. The body turns with his run (see
// usePlayback). His letter stays upright so it can always be read.
export function PlayerMarker({ player, watch = false, quiet = false, picked = false, tag, ref }: PlayerMarkerProps) {
  const isOffense = player.side === 'offense'
  return (
    <g ref={ref} data-player={player.id} transform={toTransform(player.start)}>
      <g className={`${isOffense ? styles.offense : styles.defense} ${quiet ? styles.quiet : ''}`}>
        <ellipse className={styles.shadow} cx={0.22} cy={0.3} rx={1.08} ry={0.86} />
        {(watch || picked) && (
          <circle className={`${styles.ring} ${picked ? styles.picked : ''}`} r={1.42} />
        )}
        <g data-body transform={`rotate(${isOffense ? 0 : 180})`}>
          <ellipse data-foot className={styles.shoe} cx={-0.36} cy={0.12} rx={0.17} ry={0.34} />
          <ellipse data-foot className={styles.shoe} cx={0.36} cy={0.12} rx={0.17} ry={0.34} />
          {/* Arms, reaching a little forward. Linemen reach farther when they lock up. */}
          {[-1, 1].map((side) => (
            <g key={side} data-arm>
              <path className={styles.sleeve} d={`M${side * 0.8} 0.02 Q${side * 1.04} -0.22 ${side * 0.86} -0.5`} />
              <circle className={styles.glove} cx={side * 0.84} cy={-0.56} r={0.14} />
            </g>
          ))}
          {/* Shoulder pads under the jersey. */}
          <path
            className={styles.jersey}
            d="M-0.97 0.06 C-0.99 -0.3 -0.62 -0.46 -0.3 -0.42 H0.3 C0.62 -0.46 0.99 -0.3 0.97 0.06 C0.95 0.46 0.6 0.66 0 0.68 C-0.6 0.66 -0.95 0.46 -0.97 0.06 Z"
          />
          <path className={styles.trim} d="M-0.86 -0.14 Q-0.72 0.1 -0.82 0.4 M0.86 -0.14 Q0.72 0.1 0.82 0.4" />
          <path className={styles.shine} d="M-0.78 -0.2 Q-0.5 -0.37 -0.28 -0.33 M0.28 -0.33 Q0.5 -0.37 0.78 -0.2" />
          {/* The helmet and its face mask. */}
          <path className={styles.mask} d="M-0.3 -0.74 Q0 -1.14 0.3 -0.74 M-0.13 -0.98 V-0.8 M0.13 -0.98 V-0.8" />
          <ellipse className={styles.helmet} cx={0} cy={-0.54} rx={0.4} ry={0.43} />
          <path className={styles.stripe} d="M0 -0.95 V-0.13" />
          <ellipse className={styles.gleam} cx={-0.15} cy={-0.66} rx={0.09} ry={0.14} />
        </g>
        <text className={styles.label} y={isOffense ? 0.27 : -0.22}>
          {player.label}
        </text>
        {tag && (
          <text className={styles.tag} data-tag>
            {tag.split(' ').map((word, i, words) => (
              <tspan key={word} x={0} y={isOffense ? 1.65 + i * 0.6 : -1.65 - (words.length - 1 - i) * 0.6}>
                {word}
              </tspan>
            ))}
          </text>
        )}
      </g>
    </g>
  )
}
