import { Lightbulb, Medal, Target } from 'lucide-react'
import ui from '../../components/ui/ui.module.css'
import { CHALLENGES, nextUp, type Standing } from '../../engine/challenges'
import type { DraftPlayer } from '../../types/draft'
import panel from './Panel.module.css'
import styles from './Scoreboard.module.css'
import type { Judged } from './useJudge'

const COLORS = ['#ff7a1a', '#ffd23f', '#35c8ff', '#46c878', '#ffffff']
const BITS = Array.from({ length: 36 }, (_, i) => i)

const Meter = ({ have, need }: { have: number; need: number }) => (
  <span className={styles.meter} aria-hidden="true">
    <i style={{ width: `${(have / need) * 100}%` }} />
  </span>
)

// The closest challenge, where the work is being done.
export function NextGoal({ standings, earned, onOpen }: { standings: Standing[]; earned: Set<string>; onOpen: () => void }) {
  const next = nextUp(standings, earned)
  if (!next) return null
  return (
    <button type="button" className={styles.goal} onClick={onOpen}>
      <Target size={24} aria-hidden />
      <strong>{next.name}</strong>
      <span>{next.goal}</span>
      <b>
        {next.have}/{next.need}
      </b>
      <Meter {...next} />
    </button>
  )
}

export function Challenges({ standings, earned }: { standings: Standing[]; earned: Set<string> }) {
  if (standings.length === 0) return null
  return (
    <div>
      <h2 className={panel.heading}>
        Challenges <span>{standings.filter(({ id }) => earned.has(id)).length} of {standings.length} won</span>
      </h2>
      <ul className={styles.badges}>
        {standings.map((standing) => {
          const isEarned = earned.has(standing.id)
          return (
            <li key={standing.id} className={isEarned ? styles.earned : ''}>
              <strong>
                {isEarned ? <Medal size={20} aria-label="Won" /> : <Target size={18} aria-hidden />} {standing.name}
              </strong>
              {standing.goal}
              {!isEarned && (
                <>
                  <span>{standing.have} of {standing.need}</span>
                  <Meter {...standing} />
                </>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// Changes that would beat more of them. Undo puts the play back.
export function Ideas({ judged: { scores, ideas, isLooking, findIdeas }, isOffense, onTry }: { judged: Judged; isOffense: boolean; onTry: (players: DraftPlayer[]) => void }) {
  if (!scores || scores.length === 0 || scores.every(({ isWin }) => isWin)) return null
  const wins = scores.filter(({ isWin }) => isWin).length
  return (
    <div className={styles.ideas} aria-live="polite">
      {!ideas && (
        <button type="button" className={ui.button} disabled={isLooking} onClick={findIdeas}>
          <Lightbulb size={18} aria-hidden /> {isLooking ? 'Trying things out…' : isOffense ? 'Find a better route' : 'Find a better call'}
        </button>
      )}
      {ideas?.length === 0 && <p className={panel.about}>No single change does better than this. Try moving someone, or a different formation.</p>}
      {ideas?.map((idea) => (
        <div key={idea.title} className={styles.idea}>
          <em>+{idea.wins - wins}</em>
          <span>
            <strong>{idea.title}</strong>
            {idea.about}. {isOffense ? 'Beats' : 'Stops'} {idea.wins} of {scores.length}.
          </span>
          <button type="button" className={ui.button} aria-label={`Try ${idea.title}`} onClick={() => onTry(idea.players)}>
            Try it
          </button>
        </div>
      ))}
    </div>
  )
}

// Over the field when a challenge is won.
export function Won({ ids }: { ids: string[] }) {
  const won = CHALLENGES.filter(({ id }) => ids.includes(id))
  // The hardest one, if they all came at once.
  const best = won.at(-1)
  if (!best) return null
  return (
    <div className={styles.won} role="status" data-won>
      <span className={styles.bits} aria-hidden="true">
        {BITS.map((i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length], animationDelay: `${(i % 9) * 80}ms` }} />
        ))}
      </span>
      <Medal size={64} strokeWidth={1.6} aria-hidden />
      <strong>{best.name}</strong>
      <p>
        {best.goal}. Done!{won.length > 1 && ` And ${won.length - 1} more.`}
      </p>
    </div>
  )
}
