import { Undo2 } from 'lucide-react'
import ui from '../../components/ui/ui.module.css'
import { askAfter, otherTeam, pointsOf, teamWith, type Entry } from '../../engine/gameLog'
import type { GameRules } from '../../engine/gameRules'
import type { Team } from '../../types/game'
import styles from './GameActions.module.css'

type LastEntryProps = {
  last: Entry
  text: string
  rules: GameRules
  them: string
  failed: boolean
  onExtra: (team: Team, points: number) => void
  onReturned: () => void
  onUndo: () => void
}

// What just happened, with what can still be added to it. Calling the next play skips that.
export function LastEntry({ last, text, rules, them, failed, onExtra, onReturned, onUndo }: LastEntryProps) {
  const ask = askAfter(last)
  const scored = pointsOf(last)?.team
  const nameOf = (team: Team) => (team === 'us' ? 'we' : them)
  return (
    <div className={`${styles.last} ${ask ? styles.asks : ''}`}>
      <span role="status">{text}</span>
      {ask === 'extra-point' && scored && (
        <div role="group" aria-label="Extra point">
          <span className={styles.ask}>Extra point?</span>
          {rules.extras.map(({ name, points }) => (
            <button key={name} type="button" className={ui.button} onClick={() => onExtra(scored, points)}>
              {name} +{points}
            </button>
          ))}
          <button type="button" className={ui.button} onClick={() => onExtra(scored, 0)}>
            No good
          </button>
        </div>
      )}
      {ask === 'returned' && (
        <button type="button" className={ui.button} onClick={onReturned}>
          Did {nameOf(otherTeam(teamWith(last.side)))} run it back for a touchdown?
        </button>
      )}
      <button type="button" className={ui.button} onClick={onUndo}>
        <Undo2 size={17} aria-hidden /> Undo
      </button>
      {failed && (
        <p className={styles.wrong} role="alert">
          Your browser wouldn’t save that. Its storage may be full or turned off.
        </p>
      )}
    </div>
  )
}
