import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { SideTabs } from '../../components/SideTabs/SideTabs'
import ui from '../../components/ui/ui.module.css'
import { DRILLS_ON, isGroupOf, sideOfDrill } from '../../engine/drill'
import { habitOf, lately, tallyReps, toughest } from '../../engine/repStats'
import { useReps } from '../../store/reps'
import type { RepResult } from '../../types/rep'
import { DRILLS, MIXES, POSITIONS, REPS } from './drills'
import styles from './Train.module.css'
import { usePracticePlays } from './usePlays'

const HARDEST = 5
const nameOf = (group?: string) => POSITIONS.find(({ who }) => who === group)?.name

// Where a player picks what to practice, and sees how it's going.
export function Train() {
  const { plays, one, own, from, side, positions, asked, who, change, ready, repsIn } = usePracticePlays()
  const reps = useReps((state) => state.reps)
  const hardest = toughest(reps)
    .filter(({ kind, group }) => (kind === 'job' ? group && isGroupOf(group, side) : sideOfDrill(kind) === side))
    .slice(0, HARDEST)
  const { today, days } = habitOf(reps)
  const recent = lately(reps)
  const search = one ? `?play=${one.id}` : ''
  // With one play, only what it has is worth showing. Reading a defense works with one play, but
  // reading the same offense every time doesn't.
  const others = DRILLS_ON[side].filter((kind) => !one || (side === 'offense' && ready.has(kind)))
  const canMix = !one && others.filter((kind) => ready.has(kind)).length > 0 && ready.has('job')
  const hasGroups = !one && (own.starred.length > 0 || own.mine.length > 0)
  const jobReps = reps.filter((rep) => rep.kind === 'job' && rep.group && isGroupOf(rep.group, asked))
  const tabs = !one && (
    <SideTabs
      label="Side to practice"
      active={side}
      onChange={(next) => change({ side: next })}
      tabs={[
        { side: 'offense', title: 'Offense' },
        { side: 'defense', title: 'Defense' },
      ]}
    />
  )

  return (
    <>
      <PageHeader
        start={
          <Link className={ui.iconButton} to={one ? `/plays/${one.id}` : '/'} aria-label={one ? `Back to ${one.name}` : 'Dashboard'}>
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Practice"
        subtitle={one ? `Only ${one.name}` : `Up to ${REPS} reps at a time`}
        info={tabs}
      >
        {one && (
          <Link className={ui.button} to="/train" replace>
            All plays
          </Link>
        )}
      </PageHeader>
      <main className={styles.page}>
        {tabs && <div className={styles.topTabs}>{tabs}</div>}
        {reps.length > 0 && !one && (
          <dl className={`night ${styles.stats}`}>
            <div>
              <dt>{today === 1 ? 'rep today' : 'reps today'}</dt>
              <dd>{today}</dd>
            </div>
            <div>
              <dt>{days === 1 ? 'day in a row' : 'days in a row'}</dt>
              <dd>{days}</dd>
            </div>
            <div>
              <dt>
                of your last {recent.answers.length} right
                {recent.before !== undefined && recent.before !== recent.right && `, ${recent.right > recent.before ? 'up' : 'down'} from ${recent.before}`}
              </dt>
              <dd>{recent.right}</dd>
            </div>
          </dl>
        )}

        {hasGroups && (
          <div className={styles.from} role="group" aria-label="Plays to practice">
            {(
              [
                { value: 'all', name: 'All plays', count: plays.filter(({ category }) => category !== 'special-teams').length },
                { value: 'starred', name: 'Starred', count: own.starred.length },
                { value: 'mine', name: 'My plays', count: own.mine.length },
              ] as const
            ).map(({ value, name, count }) => (
              <button key={value} type="button" aria-pressed={from === value} disabled={count === 0} onClick={() => change({ from: value })}>
                {name} <span>{count}</span>
              </button>
            ))}
          </div>
        )}

        {ready.has('job') && (
          <section className={`${styles.drill} ${styles.job}`} aria-labelledby="job">
            <div>
              <p className={styles.who}>{DRILLS.job.who}</p>
              <h2 id="job">{DRILLS.job.title}</h2>
              <p className={styles.about}>{DRILLS.job.about}</p>
            </div>
            <div className={styles.positions} role="group" aria-label="Your position">
              {positions.map(({ who: option, name }) => (
                <button key={option} type="button" aria-pressed={who === option} onClick={() => change({ who: option })}>
                  {name}
                </button>
              ))}
            </div>
            <div className={styles.start}>
              <Score reps={jobReps} />
              <Link className={`${ui.button} ${ui.primary}`} to={`/train/job${search}`} aria-label={`Start: ${DRILLS.job.title}`}>
                Start{repsIn('job') < REPS ? `, ${repsIn('job')} ${repsIn('job') === 1 ? 'question' : 'questions'}` : ''}
              </Link>
            </div>
          </section>
        )}

        {canMix && (
          <section className={`${styles.drill} ${styles.job}`} aria-labelledby="mix">
            <div className={styles.start}>
              <div>
                <h2 id="mix">{MIXES[side].title}</h2>
                <p className={styles.about}>{MIXES[side].about}</p>
              </div>
              <Link className={`${ui.button} ${ui.primary}`} to={`/train/${side}`} aria-label={`Start: ${MIXES[side].title}`}>
                Start
              </Link>
            </div>
          </section>
        )}

        {others.length > 0 && (
          <ul className={styles.drills} aria-label="Reading the other team">
            {others.map((kind) => {
              const { title, who: player, badge, about } = DRILLS[kind]
              return (
                <li key={kind} className={styles.drill}>
                  <span className={`${styles.badge} ${side === 'defense' ? styles.defender : ''}`} aria-hidden="true">
                    {badge}
                  </span>
                  <div>
                    <p className={styles.who}>{player}</p>
                    <h2>{title}</h2>
                  </div>
                  <p className={styles.about}>{about}</p>
                  <Score reps={reps.filter((rep) => rep.kind === kind)} />
                  {ready.has(kind) ? (
                    <Link className={`${ui.button} ${ui.primary}`} to={`/train/${kind}${search}`} aria-label={`Start: ${title}`}>
                      Start
                    </Link>
                  ) : (
                    <p className={styles.missing}>
                      {from !== 'all'
                        ? `None of ${from === 'starred' ? 'your starred plays' : 'your own plays'} work for this drill.`
                        : kind === 'run-pass' || kind === 'run-way'
                          ? 'This needs runs, and your kind of football doesn’t have enough yet. Draw some to turn it on.'
                          : kind === 'blitz'
                            ? 'This needs a blitz, and your kind of football doesn’t have one.'
                          : 'Draw an offense and a defense for your team size first.'}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {hardest.length > 0 && !one && (
          <section className={styles.panel} aria-labelledby="hardest">
            <h2 id="hardest">To work on</h2>
            <p className={styles.note}>These come up more often. Get one right twice in a row and it’s off the list.</p>
            <ul>
              {hardest.map(({ kind, group, id, name, tries, missed }) => (
                <li key={`${kind} ${group} ${id}`}>
                  <span>
                    <strong>{name}</strong> {group ? nameOf(group) : DRILLS[kind].title}
                  </span>
                  <span>
                    Missed {missed} of {tries}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className={styles.note}>
          The players here follow simple rules, so some answers may differ from what your coach teaches. Your coach has the last
          word. Your reps are saved on this device only.
        </p>
      </main>
    </>
  )
}

// How it's been going, with a mark for each of the last few.
function Score({ reps }: { reps: RepResult[] }) {
  const { seconds } = tallyReps(reps)
  const { answers, right } = lately(reps)
  if (answers.length === 0) return <p className={styles.score}>Not tried yet</p>
  return (
    <p className={styles.score}>
      <span className={styles.marks} aria-hidden="true">
        {answers.map((isRight, i) => (
          <i key={i} className={isRight ? styles.hit : styles.miss} />
        ))}
      </span>
      {right} of the last {answers.length} right{seconds !== undefined && `, ${seconds.toFixed(1)} seconds to decide`}
    </p>
  )
}
