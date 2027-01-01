import { ArrowLeft, Pencil, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import ui from '../../components/ui/ui.module.css'
import { isGroupOf } from '../../engine/drill'
import { habitOf } from '../../engine/repStats'
import { ENOUGH, nextUp, skillsOf, thisWeek, type Level, type Skill } from '../../engine/report'
import { usePractice } from '../../store/practice'
import { useReps } from '../../store/reps'
import { useTeammates } from '../../store/teammates'
import type { RepResult } from '../../types/rep'
import type { Teammate } from '../../types/teammate'
import { TeammateForm } from './TeammateForm'
import { ToWorkOn } from './ToWorkOn'
import { DRILLS, POSITIONS } from './drills'
import styles from './Report.module.css'
import train from './Train.module.css'
import { usePracticePlays } from './usePlays'
import { usePracticing } from './usePracticing'

const LEVELS: Record<Level, string> = { strong: 'Strong', coming: 'Getting there', work: 'Needs work' }
// Less than this isn't a real change, in seconds.
const SAME = 0.15

const positionOf = (who: string) => POSITIONS.find((option) => option.who === who)!.name

// How each player is doing, and the one thing to do next.
export function Report() {
  const { teammates, player, reps, all } = usePracticing()
  const { side, who, asked, own, change, mine } = usePracticePlays()
  const save = useTeammates((state) => state.save)
  const remove = useTeammates((state) => state.remove)
  const forget = useReps((state) => state.forget)
  const savedFrom = usePractice((state) => state.from)
  const [form, setForm] = useState<'add' | 'edit'>()
  const [failed, setFailed] = useState(false)

  const position = player?.group ?? asked
  const skills = skillsOf(reps, position)
  const next = nextUp(skills)
  const { days } = habitOf(reps)
  const name = player?.name ?? 'You'
  const about = player ? positionOf(player.group) : who === 'all' ? (side === 'offense' ? 'All of offense' : 'All of defense') : positionOf(who)
  const limited = savedFrom !== 'all' && own[savedFrom].length > 0

  function keep(teammate: Teammate) {
    const isSaved = save(teammate)
    setFailed(!isSaved)
    if (!isSaved) return
    change({ playerId: teammate.id })
    setForm(undefined)
  }

  function takeOff({ id, name: gone }: Teammate) {
    if (!window.confirm(`Remove ${gone} and all of their reps and stats? This can’t be undone.`)) return
    // Reps first, so none are left behind without a name.
    const isGone = forget(id) && remove(id)
    setFailed(!isGone)
    if (isGone) change({ playerId: undefined })
    setForm(undefined)
  }

  function pick(playerId?: string) {
    change({ playerId })
    setForm(undefined)
  }

  return (
    <>
      <PageHeader
        start={
          <Link className={ui.iconButton} to="/train" aria-label="Back to practice">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Player reports"
        subtitle="How each player is doing in practice"
      >
        <button type="button" className={ui.button} onClick={() => setForm('add')}>
          <UserPlus size={18} aria-hidden /> Add a player
        </button>
      </PageHeader>
      <main className={`${train.page} ${styles.page}`}>
        <section className={train.panel} aria-labelledby="players">
          <h2 id="players">Players</h2>
          {form === 'add' && <TeammateForm onSave={keep} onCancel={() => setForm(undefined)} />}
          {failed && (
            <p className={train.note} role="alert">
              Your browser wouldn’t save that. Its storage may be full or turned off.
            </p>
          )}
          <div className={styles.players} role="group" aria-label="Whose report">
            <PlayerRow name="You" about="No name on these reps" reps={all.filter(({ playerId }) => !playerId)} isPicked={!player} onPick={() => pick()} />
            {teammates.map((teammate) => {
              const theirs = all.filter(({ playerId }) => playerId === teammate.id)
              return (
                <PlayerRow
                  key={teammate.id}
                  name={teammate.name}
                  about={positionOf(teammate.group)}
                  reps={theirs}
                  next={nextUp(skillsOf(theirs, teammate.group))}
                  isPicked={teammate.id === player?.id}
                  onPick={() => pick(teammate.id)}
                />
              )
            })}
          </div>
          {teammates.length === 0 && form !== 'add' && <p className={train.note}>Add your players to give each one their own practice and their own report.</p>}
        </section>

        <div className={styles.report}>
          <section className={train.panel} aria-labelledby="who">
            <div className={styles.title}>
              <div>
                <h2 id="who">{name}</h2>
                <p className={train.note}>
                  {about}. {thisWeek(reps)} reps in the last 7 days{days > 1 && `, ${days} days in a row`}.
                </p>
              </div>
              {player && (
                <>
                  <button type="button" className={ui.iconButton} aria-label={`Change ${name}`} onClick={() => setForm('edit')}>
                    <Pencil size={18} aria-hidden />
                  </button>
                  <button type="button" className={ui.iconButton} aria-label={`Remove ${name}`} onClick={() => takeOff(player)}>
                    <Trash2 size={18} aria-hidden />
                  </button>
                </>
              )}
            </div>
            {form === 'edit' && player && <TeammateForm key={player.id} teammate={player} onSave={keep} onCancel={() => setForm(undefined)} />}
            <div className={styles.next}>
              <p>
                <span>Next</span>
                <strong>{next ? DRILLS[next.kind].title : 'Keep it sharp'}</strong>
                {whyOf(next)}
              </p>
              {mine.length > 0 ? (
                <Link className={`${ui.button} ${ui.primary}`} to={`/train/${next && mine.includes(next.kind) ? next.kind : 'mine'}`}>
                  Start
                </Link>
              ) : (
                <p className={train.note}>{limited ? 'The plays picked in Practice don’t have anything for this position.' : 'Your kind of football has nothing for this position.'}</p>
              )}
            </div>
          </section>

          <section className={train.panel} aria-labelledby="skills">
            <h2 id="skills">Skills</h2>
            <ul className={styles.skills}>
              {skills.map((skill) => (
                <SkillRow key={skill.kind} skill={skill} />
              ))}
            </ul>
            <p className={train.note}>
              Each one goes by the last 20 reps, and right answers from guessing don’t count. It shows how well someone reads plays here, not how well
              they play. The coach has the last word.
            </p>
          </section>
          {player && (
            <Link className={`${ui.button} ${styles.games}`} to={`/stats?player=${player.id}`}>
              {name}’s game stats
            </Link>
          )}
          <ToWorkOn reps={reps} counts={(kind, group) => skills.some((skill) => skill.kind === kind) && (!group || isGroupOf(group, position))} />
          <p className={train.note}>Names and reps stay on this device. Nothing is sent anywhere.</p>
        </div>
      </main>
    </>
  )
}

function whyOf(next?: Skill): string {
  if (!next) return 'Everything is strong. A few mixed reps will keep it that way.'
  const { level, tries, right, mistakes } = next
  if (!level) return tries === 0 ? 'Not tried yet.' : `${ENOUGH - tries} more ${ENOUGH - tries === 1 ? 'rep' : 'reps'} to see how it’s going.`
  return `${right} of the last ${tries} right. ${mistakes[0] ? `${mistakes[0].text}, ${mistakes[0].times} times.` : ''}`
}

type PlayerRowProps = { name: string; about: string; reps: RepResult[]; next?: Skill; isPicked: boolean; onPick: () => void }

function PlayerRow({ name, about, reps, next, isPicked, onPick }: PlayerRowProps) {
  const count = thisWeek(reps)
  return (
    <button type="button" aria-pressed={isPicked} onClick={onPick}>
      <strong>{name}</strong>
      <span>{about}</span>
      <span>
        {reps.length === 0 ? 'No reps yet' : `${count} ${count === 1 ? 'rep' : 'reps'} this week`}
        {reps.length > 0 && next?.level && `. ${LEVELS[next.level]}: ${DRILLS[next.kind].title.toLowerCase()}`}
      </span>
    </button>
  )
}

function SkillRow({ skill: { kind, tries, right, level, score = 0, seconds, secondsBefore, mistakes } }: { skill: Skill }) {
  const change = seconds !== undefined && secondsBefore !== undefined ? seconds - secondsBefore : 0
  return (
    <li>
      <div className={styles.skill}>
        <strong>{DRILLS[kind].title}</strong>
        <span className={level && styles[level]}>{level ? LEVELS[level] : tries === 0 ? 'Not tried yet' : `${ENOUGH - tries} more ${ENOUGH - tries === 1 ? 'rep' : 'reps'} to see`}</span>
      </div>
      <div className={styles.bar} aria-hidden="true">
        <div className={level && styles[level]} style={{ width: level ? `${Math.max(4, score * 100)}%` : 0 }} />
      </div>
      {level && (
        <p>
          {right} of the last {tries} right
          {seconds !== undefined && `, ${seconds.toFixed(1)} seconds to decide`}
          {Math.abs(change) >= SAME && ` (${change < 0 ? 'faster' : 'slower'}, from ${secondsBefore!.toFixed(1)})`}
        </p>
      )}
      {mistakes.map(({ text, times }) => (
        <p key={text} className={styles.mistake}>
          {text}, {times} times
        </p>
      ))}
    </li>
  )
}
