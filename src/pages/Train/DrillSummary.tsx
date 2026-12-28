import { ArrowLeft, Check, X } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import ui from '../../components/ui/ui.module.css'
import type { Rep, Verdict } from '../../engine/drill'
import { tallyReps } from '../../engine/repStats'
import type { DrillKind, RepResult } from '../../types/rep'
import styles from './DrillSummary.module.css'
import { DRILLS } from './drills'

export type Answered = { rep: Rep; verdict: Verdict; result: RepResult }

type DrillSummaryProps = { kind: DrillKind; answers: Answered[]; back: string; onAgain: () => void }

export function DrillSummary({ kind, answers, back, onAgain }: DrillSummaryProps) {
  const { tries, right, seconds } = tallyReps(answers.map(({ result }) => result))
  return (
    <>
      <PageHeader
        start={
          <Link className={`${ui.iconButton} ${ui.plain}`} to={back} aria-label="Back to practice">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title={DRILLS[kind].title}
        subtitle="Set complete"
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
            <strong>{seconds === undefined ? '–' : seconds.toFixed(1)}</strong>
            seconds to decide
          </p>
        </section>
        <button type="button" className={`${ui.button} ${ui.primary}`} onClick={onAgain}>
          Go again
        </button>
        <ol className={styles.reps}>
          {answers.map(({ rep: { offense, defense }, verdict, result }) => (
            <li key={result.id}>
              {verdict.isRight ? (
                <Check className={styles.right} size={22} aria-label="Right" />
              ) : (
                <X className={styles.wrong} size={22} aria-label="Missed" />
              )}
              <p>
                <strong>
                  {offense.name} vs {defense.name}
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
