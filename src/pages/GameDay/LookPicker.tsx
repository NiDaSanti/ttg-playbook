import type { Play, Side } from '../../types/play'
import styles from './GameDay.module.css'

type LookPickerProps = {
  // Our side of the ball.
  side: Side
  plays: Play[]
  value: string
  onChange: (id: string) => void
}

export function LookPicker({ side, plays, value, onChange }: LookPickerProps) {
  return (
    <label className={styles.setting}>
      <span className={styles.settingLabel}>
        {side === 'offense' ? 'They show' : 'They run'}
      </span>
      <select
        className={styles.select}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Not sure</option>
        {plays.map((play) => (
          <option key={play.id} value={play.id}>
            {play.name}
          </option>
        ))}
      </select>
    </label>
  )
}
