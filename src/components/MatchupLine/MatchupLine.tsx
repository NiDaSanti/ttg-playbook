import { toSvg } from '../../engine/coords'
import type { PairKind } from '../../engine/matchmaking'
import type { Position } from '../../types/play'
import styles from './MatchupLine.module.css'

// Yards left clear around each player, and how long a line must be to have room for "VS".
const CLEAR = 1.25
const LONG = 5.5
// How far along it goes. Closer to the defender, so it stays off the linemen.
const ALONG = 0.38

type MatchupLineProps = {
  from: Position
  to: Position
  kind: PairKind
  // Still being dragged, so it goes all the way to the finger.
  isLoose?: boolean
  quiet?: boolean
}

// Joins two players who are matched up.
export function MatchupLine({ from, to, kind, isLoose = false, quiet = false }: MatchupLineProps) {
  const [a, b] = [toSvg(from), toSvg(to)]
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (length < 0.1) return null
  const [dx, dy] = [(b.x - a.x) / length, (b.y - a.y) / length]
  // Linemen stand so close that there's hardly any line left between them.
  const clear = Math.min(CLEAR, length * 0.3)
  const end = isLoose ? 0 : clear
  const d = `M${a.x + dx * clear} ${a.y + dy * clear}L${b.x - dx * end} ${b.y - dy * end}`
  return (
    <g className={`${styles.pair} ${styles[kind]} ${quiet ? styles.quiet : ''}`} data-matchup={isLoose ? undefined : kind}>
      <path className={styles.under} d={d} />
      <path className={styles.line} d={d} />
      {!isLoose && length > LONG && kind === 'cover' && (
        <g transform={`translate(${a.x + (b.x - a.x) * ALONG} ${a.y + (b.y - a.y) * ALONG})`}>
          <g className={styles.badge}>
            <circle r={0.95} />
            <text>VS</text>
          </g>
        </g>
      )}
    </g>
  )
}
