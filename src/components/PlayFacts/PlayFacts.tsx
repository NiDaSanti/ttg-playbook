import { SITUATIONS, factsOf } from '../../engine/facts'
import { recordOf } from '../../engine/results'
import { useResults } from '../../store/results'
import type { Play } from '../../types/play'
import styles from './PlayFacts.module.css'

// The play's record and numbers in a strip, like the score bar on TV.
export function PlayFacts({ play }: { play: Play }) {
  const { tries, wins, averageYards } = recordOf(
    play.id,
    useResults((state) => state.results),
  )
  const facts = [
    ...(tries > 0
      ? [
          { label: 'Worked', value: `${wins} of ${tries}` },
          { label: 'Average', value: `${averageYards.toFixed(1).replace('-', '−')} yd` },
        ]
      : []),
    ...factsOf(play),
  ]
  return (
    <dl className={styles.facts}>
      {facts.map(({ label, value }) => (
        <div key={label} className={styles.fact}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      {play.goodOn && (
        <div className={styles.fact}>
          <dt>Good on</dt>
          <dd>{play.goodOn.map((situation) => SITUATIONS[situation]).join(', ')}</dd>
        </div>
      )}
    </dl>
  )
}
