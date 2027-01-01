import { ArrowLeft, Check, X } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import ui from '../../components/ui/ui.module.css'
import type { Rep, Verdict } from '../../engine/drill'
import { longestRun, tallyReps } from '../../engine/repStats'
import type { RepResult } from '../../types/rep'
import styles from './DrillSummary.module.css'

export type Answered = { rep: Rep; verdict: Verdict; result: RepResult }

type DrillSummaryProps = { title: string; player?: string; answers: Answered[]; back: string; onAgain: () => void }

export function DrillSummary({ title, player, answers, back, onAgain }: DrillSummaryProps) {
  const { tries, right, seconds } = tallyReps(answers.map(({ result }) => result))
  return (
    <>
      <PageHeader
        start={
          <Link className={ui.iconButton} to={back} aria-label="Back to practice">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title={title}
        subtitle={player ? `Set complete for ${player}` : 'Set complete'}
      />
      <main className={styles.page}>
        <section className={`night ${styles.board}`} aria-label="Your score">
          <p>
            <strong>
              {right} of {tries}
            </strong>
            right
          </p>
          <p>
            <strong>{longestRun(answers.map(({ result }) => result.isRight))}</strong>
            in a row
          </p>
          {seconds !== undefined && (
            <p>
              <strong>{seconds.toFixed(1)}</strong>
              seconds to decide
            </p>
          )}
        </section>
        <div className={styles.buttons}>
          <button type="button" className={`${ui.button} ${ui.primary}`} onClick={onAgain}>
            Go again
          </button>
          <Link className={ui.button} to="/train/report">
            {player ? `${player}’s report` : 'Your report'}
          </Link>
        </div>
        {right < tries && <p className={styles.next}>What you missed will come up again until you get it right twice in a row.</p>}
        <ol className={styles.reps}>
          {answers.map(({ rep: { offense, defense, viewer, question }, verdict, result }) => (
            <li key={result.id}>
              {verdict.isRight ? (
                <Check className={styles.right} size={22} aria-label="Right" />
              ) : (
                <X className={styles.wrong} size={22} aria-label="Missed" />
              )}
              <p>
                <strong>
                  {question ? `${viewer.label} in ${viewer.side === 'offense' ? offense.name : defense.name}` : `${offense.name} vs ${defense.name}`}
                </strong>
                <span>{verdict.text}</span>
              </p>
              <Link to={`/plays/${offense.id}?vs=${defense.id}`} state={{ picked: true }} aria-label={`Watch ${offense.name} against ${defense.name}`}>
                Watch
              </Link>
            </li>
          ))}
        </ol>
      </main>
    </>
  )
}
