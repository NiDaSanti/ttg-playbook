import styles from './Stepper.module.css'

type StepperProps = {
  label: string
  value: number
  min: number
  max: number
  // How much the buttons change it by, smallest first.
  steps?: number[]
  onChange: (value: number) => void
}

// Buttons instead of a text box: quicker on a sideline, and phone number pads
// have no minus sign.
export function Stepper({ label, value, min, max, steps = [1, 5], onChange }: StepperProps) {
  const step = (by: number) => (
    <button
      key={by}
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
      <span className={styles.label}>{label}</span>
      <div className={styles.stepper}>
        {[...steps].reverse().map((by) => step(-by))}
        <output>{String(value).replace('-', '−')}</output>
        {steps.map(step)}
      </div>
    </div>
  )
}
