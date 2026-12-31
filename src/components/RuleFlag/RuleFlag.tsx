import { toSvg } from '../../engine/coords'
import type { Position } from '../../types/play'
import styles from './RuleFlag.module.css'

// A penalty flag by a player who would draw one. The panel says why.
export function RuleFlag({ at, quiet = false }: { at: Position; quiet?: boolean }) {
  const { x, y } = toSvg(at)
  return (
    <g className={styles.flag} data-rule-flag opacity={quiet ? 0.35 : undefined} transform={`translate(${x + 1.15} ${y - 1.25})`} aria-hidden="true">
      <path d="M-0.75 -0.5Q-0.2 -0.95 0.25 -0.55T1 -0.6L0.8 0.45Q0.3 0.2 -0.05 0.55T-0.85 0.5Z" />
    </g>
  )
}
