import { useState } from 'react'
import ui from '../../components/ui/ui.module.css'
import { afterMiss, afterPenalty, afterPunt, callName, kickLength, spotName, startOver, type GameField, type Moment, type Penalty } from '../../engine/drive'
import { teamWith } from '../../engine/gameLog'
import { periodName, type GameRules } from '../../engine/gameRules'
import type { GameEvent, Team } from '../../types/game'
import styles from './GameActions.module.css'
import day from './GameDay.module.css'

export type Action = 'punt' | 'field-goal' | 'penalty'
// What happened, and where that leaves the ball.
export type Happened = Pick<GameEvent, 'kind' | 'team'> & Partial<Pick<GameEvent, 'points' | 'yards' | 'period'>> & { next: Moment }

// Nobody makes one from farther than this, in yards.
const LONGEST_KICK = 70

const teamName = (team: Team) => (team === 'us' ? 'Us' : 'Them')
const whereTo = ({ side, now }: Moment, field: GameField) => `${side === 'offense' ? 'Our' : 'Their'} ball, ${callName(now, field)}, ${spotName(now.spot, side, field)}`

type GameActionsProps = {
  rules: GameRules
  moment: Moment
  field: GameField
  period: number
  // Where the second half starts from, or nothing if this isn't halftime.
  atHalf?: Moment
  onOpen: (action: Action) => void
  onDone: (happened: Happened) => void
}

// Everything that isn't a play from the book.
export function GameActions({ rules, moment, field, period, atHalf, onOpen, onDone }: GameActionsProps) {
  const isOurs = moment.side === 'offense'
  const team = teamWith(moment.side)
  const kick = kickLength(moment.now, field)
  return (
    <div className={`${styles.actions} ${moment.now.down === 4 ? styles.fourth : ''}`} role="group" aria-label="Something else happened">
      {rules.punt === 'kick' && (
        <button type="button" className={ui.button} onClick={() => onOpen('punt')}>
          {isOurs ? 'Punt' : 'They punt'}
        </button>
      )}
      {rules.punt === 'give' && (
        <button type="button" className={ui.button} onClick={() => onDone({ kind: 'punt', team, next: startOver(moment, field) })}>
          {isOurs ? 'Give it up' : 'They give it up'}
        </button>
      )}
      {rules.fieldGoal && (
        <button type="button" className={ui.button} disabled={kick > LONGEST_KICK} onClick={() => onOpen('field-goal')}>
          Field goal{kick <= LONGEST_KICK && `, ${kick} yd`}
        </button>
      )}
      <button type="button" className={ui.button} onClick={() => onOpen('penalty')}>
        Penalty
      </button>
      <button type="button" className={ui.button} onClick={() => onDone({ kind: 'period', team, period: period + 1, next: atHalf ?? moment })}>
        {atHalf ? 'Halftime' : period >= rules.periods ? 'Overtime' : `Start ${periodName(period + 1, rules)}`}
      </button>
    </div>
  )
}

type ActionPanelProps = {
  action: Action
  rules: GameRules
  moment: Moment
  field: GameField
  // Where a punt ended, from the field above.
  end: number
  failed: boolean
  onDone: (happened: Happened) => void
  onBack: () => void
}

export function ActionPanel({ action, rules, moment, field, end, failed, onDone, onBack }: ActionPanelProps) {
  return (
    <section className={day.after} aria-label={action === 'punt' ? 'Punt' : action === 'penalty' ? 'Penalty' : 'Field goal'}>
      {action === 'punt' ? (
        <Punt moment={moment} field={field} end={end} onDone={onDone} />
      ) : action === 'field-goal' ? (
        <FieldGoal points={rules.fieldGoal!} back={rules.missBack} moment={moment} field={field} onDone={onDone} />
      ) : (
        <PenaltyForm yards={rules.penalties} moment={moment} field={field} onDone={onDone} />
      )}
      {failed && (
        <p className={day.error} role="alert">
          Your browser wouldn’t save this. Its storage may be full or turned off.
        </p>
      )}
      <button type="button" className={`${ui.button} ${day.back}`} onClick={onBack}>
        Never mind
      </button>
    </section>
  )
}

type PartProps = { moment: Moment; field: GameField; onDone: (happened: Happened) => void }

function Punt({ moment, field, end, onDone }: PartProps & { end: number }) {
  const next = afterPunt(moment, end, field)
  return (
    <>
      <div>
        <h2 className={day.heading}>Where did they get it?</h2>
        <p className={day.hint}>After the return. Tap the field, or drag the ball.</p>
      </div>
      <p className={day.gain} role="status">
        <strong>{end >= field.length ? 'Into the end zone' : spotName(end, moment.side, field)}</strong>
        <span>{whereTo(next, field)}</span>
      </p>
      <button
        type="button"
        className={`${ui.button} ${ui.primary} ${day.big}`}
        onClick={() => onDone({ kind: 'punt', team: teamWith(moment.side), yards: Math.max(0, end - moment.now.spot), next })}
      >
        Next play
      </button>
    </>
  )
}

function FieldGoal({ points, back, moment, field, onDone }: PartProps & { points: number; back: number }) {
  const team = teamWith(moment.side)
  const yards = kickLength(moment.now, field)
  const miss = afterMiss(moment, back, field)
  return (
    <>
      <div>
        <h2 className={day.heading}>{yards}-yard field goal</h2>
        <p className={day.hint}>{moment.side === 'offense' ? 'Ours' : 'Theirs'}. Did it go through?</p>
      </div>
      <button type="button" className={`${ui.button} ${ui.primary} ${day.big}`} onClick={() => onDone({ kind: 'field-goal', team, points, yards, next: startOver(moment, field) })}>
        Good, +{points}
      </button>
      <button type="button" className={`${ui.button} ${day.big}`} onClick={() => onDone({ kind: 'field-goal', team, yards, next: miss })}>
        No good
      </button>
      <p className={day.hint}>If it misses: {whereTo(miss, field)}.</p>
    </>
  )
}

function PenaltyForm({ yards: choices, moment, field, onDone }: PartProps & { yards: number[] }) {
  const [on, setOn] = useState<Team>('us')
  const [yards, setYards] = useState(choices[0])
  // An automatic first down, or losing the down.
  const [isExtra, setIsExtra] = useState(false)
  const onOffense = on === teamWith(moment.side)
  const penalty: Penalty = { onOffense, yards, firstDown: isExtra && !onOffense, losesDown: isExtra && onOffense }
  const { moved, ...next } = afterPenalty(moment, penalty, field)
  return (
    <>
      <div>
        <h2 className={day.heading}>Penalty on</h2>
        <p className={day.hint}>Marked from where the play started. For a spot foul, move the ball after.</p>
      </div>
      <div className={day.choices} role="group" aria-label="Who it was on">
        {(['us', 'them'] as const).map((team) => (
          <button
            key={team}
            type="button"
            aria-pressed={team === on}
            onClick={() => {
              setOn(team)
              setIsExtra(false)
            }}
          >
            {teamName(team)}
          </button>
        ))}
      </div>
      <div className={day.choices} role="group" aria-label="Yards">
        {choices.map((choice) => (
          <button key={choice} type="button" aria-pressed={choice === yards} onClick={() => setYards(choice)}>
            {choice} yards
          </button>
        ))}
      </div>
      <div className={day.choices}>
        <button type="button" aria-pressed={isExtra} onClick={() => setIsExtra(!isExtra)}>
          {onOffense ? 'Loses the down too' : 'Automatic first down'}
        </button>
      </div>
      <p className={day.gain} role="status">
        <strong>{callName(next.now, field)}</strong>
        <span>
          {whereTo(next, field)}
          {moved < yards && '. Half the distance'}
        </span>
      </p>
      <button type="button" className={`${ui.button} ${ui.primary} ${day.big}`} onClick={() => onDone({ kind: 'penalty', team: on, yards: moved, next })}>
        Mark it off
      </button>
    </>
  )
}
