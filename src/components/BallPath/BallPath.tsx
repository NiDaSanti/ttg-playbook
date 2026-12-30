import { toSvg } from '../../engine/coords'
import type { Position } from '../../types/play'
import styles from './BallPath.module.css'

// Yards left clear around each player, and how much the line bends.
const CLEAR = 1.3
const BEND = 0.32
// Bends at least this far, so it shows between two players side by side.
const LEAST = 3.2

// The ball going from one player to the next, before anyone moves. It always bends to the same
// side, so there and back again don't cover each other up.
export function BallPath({ from, to, number, isFake }: { from: Position; to: Position; number: number; isFake: boolean }) {
  const [a, b] = [toSvg(from), toSvg(to)]
  const long = Math.hypot(b.x - a.x, b.y - a.y)
  if (long < 0.1) return null
  const bend = Math.max(BEND, LEAST / long)
  const middle = { x: (a.x + b.x) / 2 - (b.y - a.y) * bend, y: (a.y + b.y) / 2 + (b.x - a.x) * bend }
  const edge = (at: Position) => {
    const away = Math.hypot(middle.x - at.x, middle.y - at.y)
    const clear = Math.min(CLEAR, away * 0.6)
    return { x: at.x + ((middle.x - at.x) / away) * clear, y: at.y + ((middle.y - at.y) / away) * clear }
  }
  const [start, end] = [edge(a), edge(b)]
  const way = Math.atan2(end.y - middle.y, end.x - middle.x)
  const wing = (turn: number) => `${end.x - Math.cos(way + turn) * 0.8} ${end.y - Math.sin(way + turn) * 0.8}`
  const d = `M${start.x} ${start.y}Q${middle.x} ${middle.y} ${end.x} ${end.y}`
  const tip = `M${wing(0.55)}L${end.x} ${end.y}L${wing(-0.55)}`
  // The middle of the curve, not of its bend.
  const badge = { x: (start.x + 2 * middle.x + end.x) / 4, y: (start.y + 2 * middle.y + end.y) / 4 }
  return (
    <g className={styles.ball} data-fake={isFake || undefined} data-ball-path={number}>
      <path className={styles.under} d={`${d}${tip}`} />
      <path className={styles.line} d={d} />
      <path className={styles.tip} d={tip} />
      <g transform={`translate(${badge.x} ${badge.y})`}>
        <circle r={0.8} />
        <text>{number}</text>
      </g>
    </g>
  )
}
