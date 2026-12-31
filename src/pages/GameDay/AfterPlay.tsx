import ui from '../../components/ui/ui.module.css'
import { afterPlay, callName, spotName, type GameField, type Moment } from '../../engine/drive'
import type { Ending } from '../../types/result'
import styles from './GameDay.module.css'

export type Ended = { yards: number; ending: Ending }

type AfterPlayProps = {
  field: GameField
  moment: Moment
  // Where the ball is now, from the field above.
  end: number
  isRun: boolean
  failed: boolean
  onDone: (ended: Ended) => void
  onBack: () => void
}

const gainName = (yards: number) => (yards === 0 ? 'No gain' : yards > 0 ? `Gain of ${yards}` : `Loss of ${-yards}`)

// What happened, in as few taps as it takes: put the ball where it ended, then go on to the next play.
export function AfterPlay({ field, moment, end, isRun, failed, onDone, onBack }: AfterPlayProps) {
  const { side, now } = moment
  const yards = end - now.spot
  const isIn = end >= field.length
  const next = afterPlay(moment, { yards, ending: isIn ? 'touchdown' : 'normal' }, field)
  const isSwitch = next.side !== side
  return (
    <section className={styles.after} aria-label="After the play">
      <div>
        <h2 className={styles.heading}>Where did it end?</h2>
        <p className={styles.hint}>Tap the field, or drag the ball.</p>
      </div>
      <p className={styles.gain} role="status">
        <strong>{isIn ? 'Touchdown' : gainName(yards)}</strong>
        <span>
          {isSwitch ? (side === 'offense' ? 'Their ball' : 'Our ball') : callName(next.now, field)}
          {isIn ? '' : `, ${spotName(next.now.spot, next.side, field)}`}
        </span>
      </p>
      <button type="button" className={`${ui.button} ${ui.primary} ${styles.big}`} onClick={() => onDone({ yards, ending: isIn ? 'touchdown' : 'normal' })}>
        Next play
      </button>
      <div className={styles.quick} role="group" aria-label="Or, in one tap">
        <button type="button" className={ui.button} onClick={() => onDone({ yards: 0, ending: 'normal' })}>
          {isRun ? 'No gain' : 'Incomplete'}
        </button>
        <button type="button" className={ui.button} onClick={() => onDone({ yards: field.length - now.spot, ending: 'touchdown' })}>
          Touchdown
        </button>
        <button type="button" className={ui.button} onClick={() => onDone({ yards: isIn ? 0 : yards, ending: 'turnover' })}>
          Turnover
        </button>
      </div>
      {failed && (
        <p className={styles.error} role="alert">
          Your browser wouldn’t save this result. Its storage may be full or turned off.
        </p>
      )}
      <button type="button" className={`${ui.button} ${styles.back}`} onClick={onBack}>
        Call something else
      </button>
    </section>
  )
}
