import { ChevronDown } from 'lucide-react'
import type { Play } from '../../types/play'
import styles from './OpponentPicker.module.css'

type OpponentPickerProps = {
  play: Play
  opponents: Play[]
  // Empty when nobody has been picked.
  value: string
  onChange: (id: string) => void
  // The field starts over when the opponent changes, so this keeps the keyboard here.
  autoFocus?: boolean
}

// Puts another play on the other side of the ball.
export function OpponentPicker({ play, opponents, value, onChange, autoFocus }: OpponentPickerProps) {
  const other = play.category === 'offense' ? 'defense' : 'offense'
  const chosen = opponents.find(({ id }) => id === value)
  return (
    // A tap here is not a tap on the field.
    <label className={styles.picker} onPointerDown={(event) => event.stopPropagation()}>
      <span className={styles.vs} aria-hidden>
        vs
      </span>
      <span className={styles.name} aria-hidden>
        {chosen?.name ?? `Pick ${other === 'offense' ? 'an' : 'a'} ${other}`}
      </span>
      <ChevronDown className={styles.arrow} size={18} aria-hidden />
      <select
        aria-label={`Run it against ${other === 'offense' ? 'an' : 'a'} ${other}`}
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">No {other}</option>
        {opponents.map((opponent) => (
          <option key={opponent.id} value={opponent.id}>
            {opponent.name}
            {play.beats === opponent.id && ' (good for us)'}
            {opponent.beats === play.id && ' (bad for us)'}
          </option>
        ))}
      </select>
    </label>
  )
}
