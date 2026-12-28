import { Gauge } from 'lucide-react'
import { SPEEDS, useSpeed } from '../../store/speed'
import styles from './SpeedPicker.module.css'

// Slow motion to double time. It works while the play is running.
export function SpeedPicker({ className = '' }: { className?: string }) {
  const { speed, setSpeed } = useSpeed()
  return (
    <label className={`${styles.picker} ${speed === 1 ? '' : styles.changed} ${className}`}>
      <Gauge size={17} aria-hidden />
      <select aria-label="Playback speed" value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
        {SPEEDS.map(({ speed: value, name }) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}
