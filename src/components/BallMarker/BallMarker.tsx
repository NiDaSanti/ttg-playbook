import type { Ref } from 'react'
import { toTransform } from '../../engine/coords'
import type { Position } from '../../types/play'
import styles from './BallMarker.module.css'

// The ball from above. Playback moves it through the ref.
export function BallMarker({ start, ref }: { start: Position; ref?: Ref<SVGGElement> }) {
  return (
    <g ref={ref} data-ball transform={toTransform(start)}>
      <ellipse className={styles.ballShadow} cx={0.14} cy={0.2} rx={0.62} ry={0.36} />
      <path className={styles.ball} d="M-0.7 0 Q-0.36 -0.42 0 -0.42 Q0.36 -0.42 0.7 0 Q0.36 0.42 0 0.42 Q-0.36 0.42 -0.7 0 Z" />
      <path className={styles.laces} d="M-0.42 -0.29 V0.29 M0.42 -0.29 V0.29 M-0.22 -0.08 H0.22 M-0.14 -0.17 V0.01 M0 -0.17 V0.01 M0.14 -0.17 V0.01" />
    </g>
  )
}
