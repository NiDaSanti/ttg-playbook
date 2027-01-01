import { useState } from 'react'
import ui from '../../components/ui/ui.module.css'
import { afterPlay, callName, spotName, type GameField, type Moment } from '../../engine/drive'
import { creditsFor, yardsOn, type Scorebook } from '../../engine/playerStats'
import type { Tracking } from '../../store/tracking'
import type { Credit, Ending, How } from '../../types/result'
import type { Teammate } from '../../types/teammate'
import styles from './GameDay.module.css'
import { WhoDidIt, type Picked } from './WhoDidIt'

export type Ended = { yards: number; ending: Ending; how?: How; credits?: Credit[] }

type AfterPlayProps = {
  field: GameField
  moment: Moment
  // Where the ball is now, from the field above.
  end: number
  isRun: boolean
  // For player stats. Left out when nobody is on the list, or the coach doesn't keep any.
  stats?: { teammates: Teammate[]; book: Scorebook; tracking: Tracking; thrower?: string }
  failed: boolean
  onDone: (ended: Ended) => void
  onBack: () => void
}

// Close enough to their own goal line to be caught behind it.
const BACKED_UP = 20

const gainName = (yards: number) => (yards === 0 ? 'No gain' : yards > 0 ? `Gain of ${yards}` : `Loss of ${-yards}`)

// What happened, in as few taps as it takes: put the ball where it ended, then go on to the next play.
export function AfterPlay({ field, moment, end, isRun, stats, failed, onDone, onBack }: AfterPlayProps) {
  const { side, now } = moment
  const yards = end - now.spot
  const isIn = end >= field.length
  const next = afterPlay(moment, { yards, ending: isIn ? 'touchdown' : 'normal' }, field)
  const isSwitch = next.side !== side
  const [picked, setPicked] = useState<Picked>({ isPass: !isRun || stats?.book.hasRuns === false, thrower: stats?.thrower, stops: [] })
  const isPass = side === 'offense' && picked.isPass
  const gone = isIn ? 0 : yards

  function done(how: How | undefined, ended: Ended) {
    if (!stats) return onDone(ended)
    const credits = creditsFor(side, how, ended.ending, picked)
    onDone({ yards: yardsOn(how, ended.yards), ending: ended.ending, how, credits: credits.length > 0 ? credits : undefined })
  }
  // On defense, nobody says if it was a run or a pass.
  const usual: How | undefined = side === 'defense' ? undefined : isPass ? 'pass' : 'run'
  const canThrow = side === 'defense' || isPass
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
      {stats && <WhoDidIt side={side} {...stats} picked={picked} onPick={setPicked} />}
      <button type="button" className={`${ui.button} ${ui.primary} ${styles.big}`} onClick={() => done(usual, { yards, ending: isIn ? 'touchdown' : 'normal' })}>
        Next play
      </button>
      <div className={styles.quick} role="group" aria-label="Or, in one tap">
        <button type="button" className={ui.button} onClick={() => done(!stats || canThrow ? 'incomplete' : 'run', { yards: 0, ending: 'normal' })}>
          {(stats ? !canThrow : isRun) ? 'No gain' : 'Incomplete'}
        </button>
        <button type="button" className={ui.button} onClick={() => done(usual, { yards: field.length - now.spot, ending: 'touchdown' })}>
          Touchdown
        </button>
        {!stats && (
          <button type="button" className={ui.button} onClick={() => onDone({ yards: gone, ending: 'turnover' })}>
            Turnover
          </button>
        )}
        {stats && canThrow && (
          <>
            {stats.book.hasSacks && (
              <button type="button" className={ui.button} onClick={() => done('sack', { yards: gone, ending: 'normal' })}>
                Sack
              </button>
            )}
            <button type="button" className={ui.button} onClick={() => done('interception', { yards: gone, ending: 'turnover' })}>
              Intercepted
            </button>
          </>
        )}
        {now.spot <= BACKED_UP && (
          <button type="button" className={ui.button} onClick={() => done(usual, { yards: -now.spot, ending: 'safety' })}>
            Safety
          </button>
        )}
        {stats?.book.hasFumbles && (
          <button type="button" className={ui.button} onClick={() => done(usual, { yards: gone, ending: 'turnover' })}>
            {side === 'offense' ? 'Fumble lost' : 'Got a fumble'}
          </button>
        )}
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
