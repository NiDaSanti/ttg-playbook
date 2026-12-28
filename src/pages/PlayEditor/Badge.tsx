import type { Player } from '../../types/play'
import styles from './Panel.module.css'

// A player's letter on their team's color.
export function Badge({ player: { label, side } }: { player: Pick<Player, 'label' | 'side'> }) {
  return <span className={`${styles.badge} ${side === 'defense' ? styles.defender : ''}`}>{label}</span>
}
