import { useState } from 'react'
import { USUALLY, type Scorebook } from '../../engine/playerStats'
import type { Tracking } from '../../store/tracking'
import type { Side } from '../../types/play'
import type { Teammate } from '../../types/teammate'
import styles from './WhoDidIt.module.css'

// The most who can share a stop.
const SHARED = 2

export type Picked = { isPass: boolean; thrower?: string; ball?: string; stops: string[] }

type WhoDidItProps = {
  side: Side
  teammates: Teammate[]
  book: Scorebook
  tracking: Tracking
  picked: Picked
  onPick: (picked: Picked) => void
}

// Who gets credit for the play. All of it can be skipped.
export function WhoDidIt({ side, teammates, book, tracking, picked, onPick }: WhoDidItProps) {
  const { isPass, thrower, ball, stops } = picked
  const pick = (changes: Partial<Picked>) => onPick({ ...picked, ...changes })
  if (side === 'defense') {
    const toggle = (id: string) => pick({ stops: stops.includes(id) ? stops.filter((one) => one !== id) : [...stops, id].slice(-SHARED) })
    return tracking.defense ? <Names title="Who made the play?" did="stopped" teammates={teammates} picked={stops} onPick={toggle} /> : null
  }
  const once = (id: string) => pick({ ball: id === ball ? undefined : id })
  return (
    <div className={styles.who}>
      <div className={styles.row}>
        {book.hasRuns && (
          <div className={styles.how} role="group" aria-label="Run or pass">
            {[false, true].map((option) => (
              <button key={String(option)} type="button" aria-pressed={option === isPass} onClick={() => pick({ isPass: option, ball: undefined })}>
                {option ? 'Pass' : 'Run'}
              </button>
            ))}
          </div>
        )}
        {isPass && tracking.passing && (
          <label className={styles.thrower}>
            Thrown by
            <select value={thrower ?? ''} onChange={(event) => pick({ thrower: event.target.value || undefined })}>
              <option value="">Nobody picked</option>
              {teammates.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {isPass
        ? tracking.catching && <Names key="target" title="Who was it to?" did="target" teammates={teammates} picked={ball ? [ball] : []} onPick={once} />
        : tracking.running && <Names key="ran" title="Who ran it?" did="ran" teammates={teammates} picked={ball ? [ball] : []} onPick={once} />}
    </div>
  )
}

type NamesProps = { title: string; did: keyof typeof USUALLY; teammates: Teammate[]; picked: string[]; onPick: (id: string) => void }

function Names({ title, did, teammates, picked, onPick }: NamesProps) {
  const [isAll, setIsAll] = useState(false)
  const usual = teammates.filter(({ id, group }) => USUALLY[did].includes(group) || picked.includes(id))
  const shown = isAll || usual.length === 0 ? teammates : usual
  return (
    <div className={styles.names} role="group" aria-label={title}>
      <p>{title}</p>
      <div>
        {shown.map(({ id, name }) => (
          <button key={id} type="button" aria-pressed={picked.includes(id)} onClick={() => onPick(id)}>
            {name}
          </button>
        ))}
        {shown.length < teammates.length && (
          <button type="button" className={styles.more} onClick={() => setIsAll(true)}>
            Someone else
          </button>
        )}
      </div>
    </div>
  )
}
