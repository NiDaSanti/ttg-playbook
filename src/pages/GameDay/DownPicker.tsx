import { downName } from '../../engine/results'
import type { Down } from '../../types/result'
import { Stepper } from '../../components/Stepper/Stepper'
import styles from './GameDay.module.css'

type DownPickerProps = { value: Down; onChange: (value: Down) => void }

export function DownPicker({ value, onChange }: DownPickerProps) {
  return (
    <>
      <div className={styles.choices} role="group" aria-label="Down">
        {[1, 2, 3, 4].map((down) => (
          <button
            key={down}
            type="button"
            aria-pressed={down === value.down}
            onClick={() => onChange({ ...value, down })}
          >
            {downName({ down, distance: 0 }).split(' ')[0]}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={value.redZone}
          onClick={() => onChange({ ...value, redZone: !value.redZone })}
        >
          Red zone
        </button>
      </div>
      <Stepper
        label="Yards to go"
        value={value.distance}
        min={1}
        max={99}
        onChange={(distance) => onChange({ ...value, distance })}
      />
    </>
  )
}
