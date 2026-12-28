import { Flame } from 'lucide-react'
import { toSvg } from '../../engine/coords'
import type { Position } from '../../types/play'
import styles from './ReadBadge.module.css'

// Past the arrow, so it doesn't cover it.
const PAST = 1.5

type ReadBadgeProps = { start: Position; path: Position[]; number?: number; hot?: boolean; quiet?: boolean }

// When the quarterback looks at this route, at the end of it. A flame is the hot route,
// where the ball goes if the rush is fast.
export function ReadBadge({ start, path, number, hot = false, quiet = false }: ReadBadgeProps) {
  const end = path.at(-1) ?? start
  const before = path.at(-2) ?? { x: end.x, y: end.y - 1 }
  const length = Math.hypot(end.x - before.x, end.y - before.y) || 1
  const { x, y } = toSvg({
    x: end.x + ((end.x - before.x) / length) * PAST,
    y: end.y + ((end.y - before.y) / length) * PAST,
  })
  return (
    <g className={`${styles.badge} ${quiet ? styles.quiet : ''}`} data-read={number} transform={`translate(${x} ${y})`}>
      {number && (
        <>
          <circle r={0.85} />
          <text>{number}</text>
        </>
      )}
      {hot && (
        <g className={styles.hot} data-hot transform={number ? 'translate(1.75 0)' : undefined}>
          <circle r={0.85} />
          <Flame x={-0.6} y={-0.6} width={1.2} height={1.2} strokeWidth={2.5} aria-hidden />
        </g>
      )}
    </g>
  )
}
