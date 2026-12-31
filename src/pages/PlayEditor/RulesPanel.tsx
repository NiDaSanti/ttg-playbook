import { Check, ChevronDown, Flag, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import ui from '../../components/ui/ui.module.css'
import { RULE_NAMES, allowKey, allowedIn, isChecked, type Problem, type RuleId } from '../../engine/rules'
import { formatOf } from '../../engine/league'
import { useLeague } from '../../store/league'
import type { Draft, DraftPlayer } from '../../types/draft'
import styles from './RulesPanel.module.css'

type RulesPanelProps = {
  draft: Draft
  problems: Problem[]
  onPlayers: (players: DraftPlayer[]) => void
  // Test it says how the whole play did. The other steps only speak up when something's wrong.
  isFull?: boolean
}

// What a referee would flag, with a way to fix it. It never stops the coach.
export function RulesPanel({ draft, problems, onPlayers, isFull = false }: RulesPanelProps) {
  const { league, change } = useLeague()
  const [isOpen, setIsOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const allows = league.allows ?? []
  const allowed = allowedIn(draft, allows)
  const kind = formatOf({ playersPerSide: draft.teamSize, fieldWidth: draft.fieldWidth, format: draft.format })?.name
  const allow = (rule: RuleId) => setFailed(!change({ allows: [...allows, allowKey(draft, rule)] }))
  const checkAgain = (rule: RuleId) => setFailed(!change({ allows: allows.filter((key) => key !== allowKey(draft, rule)) }))

  if (!isFull && problems.length === 0) return null

  const count = `${problems.length} ${problems.length === 1 ? 'rule' : 'rules'} to check`
  const list = problems.length > 0 && (
    <ul className={styles.list}>
      {problems.map(({ rule, text, why, ids, fix }) => (
        <li key={`${rule} ${ids.join()}`}>
          <strong>{text}</strong>
          <p>{why}</p>
          <div className={styles.actions}>
            {fix && (
              <button type="button" className={`${ui.button} ${ui.primary}`} onClick={() => onPlayers(fix.players)}>
                {fix.label}
              </button>
            )}
            <button type="button" className={ui.button} onClick={() => allow(rule)}>
              My league allows this
            </button>
          </div>
        </li>
      ))}
    </ul>
  )
  const refused = failed && <p className={styles.note} role="alert">Your browser wouldn’t save that. Its storage may be full or turned off.</p>

  if (!isFull) {
    return (
      <div className={styles.rules} role="group" aria-label="Rules">
        <button type="button" className={styles.open} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          <Flag size={16} aria-hidden />
          <span>{count}</span>
          <ChevronDown size={18} aria-hidden />
        </button>
        {isOpen && list}
        {refused}
      </div>
    )
  }

  const isFullTeam = draft.players.filter(({ side }) => side === (draft.category === 'defense' ? 'defense' : 'offense')).length >= draft.teamSize
  const good = isFullTeam ? `${kind} rules: all clear` : 'No rule problems so far'
  return (
    <div className={styles.rules} role="group" aria-label="Rules" data-good={(isChecked(draft) && problems.length === 0) || undefined}>
      {isChecked(draft) ? (
        <div className={styles.title}>
          {problems.length > 0 ? <Flag size={16} aria-hidden /> : <Check size={18} aria-hidden />}
          <span>{problems.length > 0 ? `${kind}: ${count}` : good}</span>
        </div>
      ) : (
        <p className={styles.note}>
          {draft.category === 'special-teams' ? 'Rules aren’t checked on kicking plays yet.' : 'Rules aren’t checked for your own kind of football.'}
        </p>
      )}
      {list}
      {allowed.length > 0 && (
        <div className={styles.allowed}>
          <p className={styles.note}>Your league allows:</p>
          {allowed.map((rule) => (
            <button key={rule} type="button" className={ui.button} onClick={() => checkAgain(rule)}>
              {RULE_NAMES[rule]} <RotateCcw size={14} aria-hidden /> Check again
            </button>
          ))}
        </div>
      )}
      {isChecked(draft) && <p className={styles.note}>This checks what a drawing can show. Your league’s own rulebook has the last word.</p>}
      {refused}
    </div>
  )
}
