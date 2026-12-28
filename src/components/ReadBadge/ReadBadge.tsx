import { toSvg } from '../../engine/coords'
import type { Position } from '../../types/play'
import styles from './ReadBadge.module.css'

// Past the arrow, so it doesn't cover it.
const PAST = 1.5

type ReadBadgeProps = { start: Position; path: Position[]; number: number; quiet?: boolean }

// When the quarterback looks at this route, at the end of it.
export function ReadBadge({ start, path, number, quiet = false }: ReadBadgeProps) {
  const end = path.at(-1) ?? start
  const before = path.at(-2) ?? { x: end.x, y: end.y - 1 }
  const length = Math.hypot(end.x - before.x, end.y - before.y) || 1
  const { x, y } = toSvg({
    x: end.x + ((end.x - before.x) / length) * PAST,
    y: end.y + ((end.y - before.y) / length) * PAST,
  })
  return (
    <g className={`${styles.badge} ${quiet ? styles.quiet : ''}`} data-read={number} transform={`translate(${x} ${y})`}>
      <circle r={0.85} />
      <text>{number}</text>
    </g>
  )
}
