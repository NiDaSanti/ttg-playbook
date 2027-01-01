import { Settings2 } from 'lucide-react'
import { useState } from 'react'
import ui from '../../components/ui/ui.module.css'
import { LONGEST_OPPONENT, type Team } from '../../types/game'
import styles from './GameScore.module.css'

const FIXES = [-1, 1, 2, 3, 6]

type GameScoreProps = {
  score: Record<Team, number>
  timeouts: Record<Team, number>
  // For each team, each half.
  allTimeouts: number
  period: string
  down: string
  spot: string
  redZone: boolean
  withBall: Team
  opponent?: string
  onFix: (team: Team, points: number) => void
  onTimeout: (team: Team) => void
  onName: (opponent: string) => void
}

// The game at a glance, the way a broadcast shows it. Tap a team to fix its score or take a timeout.
export function GameScore({ score, timeouts, allTimeouts, period, down, spot, redZone, withBall, opponent, onFix, onTimeout, onName }: GameScoreProps) {
  const [open, setOpen] = useState<Team>()
  const names: Record<Team, string> = { us: 'Us', them: opponent || 'Them' }

  function renderTeam(team: Team) {
    return (
      <button
        type="button"
        className={`${styles.team} ${styles[team]}`}
        aria-expanded={open === team}
        aria-label={`${names[team]}, ${score[team]} points, ${timeouts[team]} timeouts left${withBall === team ? ', has the ball' : ''}. Change`}
        onClick={() => setOpen(open === team ? undefined : team)}
      >
        <span className={styles.name}>
          <b>{names[team]}</b>
          <span className={styles.timeouts}>
            {Array.from({ length: allTimeouts }, (_, i) => (
              <i key={i} className={i < timeouts[team] ? styles.left : ''} />
            ))}
          </span>
        </span>
        <svg className={withBall === team ? styles.ball : styles.noBall} viewBox="-12 -8 24 16" aria-hidden="true">
          <path d="M-11 0Q-5 -7 0 -7T11 0Q5 7 0 7T-11 0Z" />
        </svg>
        <strong>{score[team]}</strong>
      </button>
    )
  }

  return (
    <section className={`night ${styles.score}`} aria-label="Score">
      <div className={styles.board}>
        {renderTeam('us')}
        <p className={`${styles.middle} ${redZone ? styles.red : ''}`}>
          <span>{period}</span>
          <strong>{down}</strong>
          <span>{redZone ? `${spot}, red zone` : spot}</span>
        </p>
        {renderTeam('them')}
      </div>
      {open && (
        <div className={styles.edit} role="group" aria-label={`Change ${names[open]}`}>
          <Settings2 size={18} aria-hidden />
          {open === 'them' && <Opponent key={opponent} name={opponent} onName={onName} />}
          <div className={styles.fixes} role="group" aria-label="Fix the score">
            {FIXES.map((points) => (
              <button key={points} type="button" className={ui.button} disabled={score[open] + points < 0} onClick={() => onFix(open, points)}>
                {points > 0 ? `+${points}` : '−1'}
              </button>
            ))}
          </div>
          <button type="button" className={ui.button} disabled={timeouts[open] === 0} onClick={() => onTimeout(open)}>
            Timeout
          </button>
          <button type="button" className={ui.button} onClick={() => setOpen(undefined)}>
            Done
          </button>
        </div>
      )}
    </section>
  )
}

function Opponent({ name = '', onName }: { name?: string; onName: (name: string) => void }) {
  const [typed, setTyped] = useState(name)
  return (
    <input
      aria-label="Their team name"
      autoComplete="off"
      maxLength={LONGEST_OPPONENT}
      placeholder="Their team name"
      value={typed}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={() => typed.trim() !== name && onName(typed.trim())}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
    />
  )
}
