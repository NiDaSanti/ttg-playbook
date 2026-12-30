import { toSvg } from '../../engine/coords'
import type { Kick, Position } from '../../types/play'
import styles from './KickPath.module.css'

// Where a kick goes: a line that bends like it's in the air, and a target where it comes down.
export function KickPath({ from, kick, quiet = false }: { from: Position; kick: Kick; quiet?: boolean }) {
  const [start, end] = [toSvg(from), toSvg(kick.to)]
  // A field goal goes straight through. The rest hang.
  const bend = kick.type === 'field-goal' ? 0 : 0.14
  const middle = { x: (start.x + end.x) / 2 + (start.y - end.y) * bend, y: (start.y + end.y) / 2 }
  return (
    <g className={`${styles.kick} ${quiet ? styles.quiet : ''}`} data-kick>
      <path className={styles.line} d={`M${start.x} ${start.y}Q${middle.x} ${middle.y} ${end.x} ${end.y}`} />
      {kick.type !== 'field-goal' && (
        <g transform={`translate(${end.x} ${end.y})`} data-landing>
          <circle className={styles.ring} r={1.7} />
          <circle className={styles.spot} r={0.6} />
          <path className={styles.line} d="M-2.4 0H-1.2M1.2 0H2.4M0 -2.4V-1.2M0 1.2V2.4" />
        </g>
      )}
    </g>
  )
}
