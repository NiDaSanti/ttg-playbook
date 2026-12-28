import { ArrowLeft } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import ui from '../../components/ui/ui.module.css'
import { playsForDrill } from '../../engine/drill'
import { tallyReps, toughest } from '../../engine/repStats'
import { useReps } from '../../store/reps'
import { drillKindSchema } from '../../types/rep'
import { DRILLS, REPS } from './drills'
import styles from './Train.module.css'
import { usePlays } from './usePlays'

const HARDEST = 5

// Where a player picks what to practice, and sees how it's going.
export function Train() {
  const plays = usePlays()
  const reps = useReps((state) => state.reps)
  const [params] = useSearchParams()
  const only = plays.find(({ id }) => id === params.get('play'))
  // With one play, run or pass would have the same answer every time.
  const kinds = drillKindSchema.options.filter((kind) => !only || kind !== 'run-pass')
  const hardest = toughest(reps).slice(0, HARDEST)

  return (
    <>
      <PageHeader
        start={
          <Link className={`${ui.iconButton} ${ui.plain}`} to={only ? `/plays/${only.id}` : '/'} aria-label={only ? `Back to ${only.name}` : 'Dashboard'}>
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Practice"
        subtitle={only ? `${only.name}, against any defense` : `${REPS} reps at a time, about 2 minutes`}
      >
        {only && (
          <Link className={ui.button} to="/train" replace>
            All plays
          </Link>
        )}
      </PageHeader>
      <main className={styles.page}>
        <ul className={styles.drills}>
          {kinds.map((kind) => {
            const { title, who, badge, about } = DRILLS[kind]
            const { offense, defense } = playsForDrill(kind, plays)
            const isReady = defense.length > 0 && (only ? offense.includes(only) : offense.length > 0)
            const { tries, right, seconds } = tallyReps(reps.filter((rep) => rep.kind === kind))
            return (
              <li key={kind} className={styles.drill}>
                <span className={`${styles.badge} ${kind === 'run-pass' ? styles.defender : ''}`} aria-hidden="true">
                  {badge}
                </span>
                <div>
                  <p className={styles.who}>{who}</p>
                  <h2>{title}</h2>
                </div>
                <p className={styles.about}>{about}</p>
                <p className={styles.score}>
                  {tries === 0 ? 'Not tried yet' : `${right} of ${tries} right`}
                  {seconds !== undefined && `, ${seconds.toFixed(1)} seconds to decide`}
                </p>
                {isReady ? (
                  <Link className={`${ui.button} ${ui.primary}`} to={`/train/${kind}${only ? `?play=${only.id}` : ''}`} aria-label={`Start: ${title}`}>
                    Start
                  </Link>
                ) : (
                  <p className={styles.missing}>
                    {only
                      ? `${only.name} doesn’t have what this drill needs.`
                      : kind === 'run-pass'
                        ? 'This needs at least one run, and your kind of football doesn’t have one yet. Draw one to turn it on.'
                        : 'Draw an offense and a defense for your team size first.'}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
        {hardest.length > 0 && (
          <section className={styles.panel} aria-labelledby="hardest">
            <h2 id="hardest">Missed most</h2>
            <ul>
              {hardest.map(({ kind, name, tries, missed }) => (
                <li key={`${kind} ${name}`}>
                  <span>
                    <strong>{name}</strong> {DRILLS[kind].title}
                  </span>
                  <span>
                    {missed} of {tries}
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
