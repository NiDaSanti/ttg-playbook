import styles from './GameDay.module.css'

type StepperProps = {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}

// Buttons instead of a text box: quicker on a sideline, and phone number pads
// have no minus sign.
export function Stepper({ label, value, min, max, onChange }: StepperProps) {
  const step = (by: number) => (
    <button
      type="button"
      aria-label={`${label}: ${by > 0 ? 'add' : 'take away'} ${Math.abs(by)}`}
      disabled={by > 0 ? value >= max : value <= min}
      onClick={() => onChange(Math.min(max, Math.max(min, value + by)))}
    >
      {by > 0 ? `+${by}` : `−${-by}`}
    </button>
  )
  return (
    <div className={styles.setting} role="group" aria-label={label}>
      <span className={styles.settingLabel}>{label}</span>
      <div className={styles.stepper}>
        {step(-5)}
        {step(-1)}
        <output>{String(value).replace('-', '−')}</output>
        {step(1)}
        {step(5)}
      </div>
    </div>
  )
}
