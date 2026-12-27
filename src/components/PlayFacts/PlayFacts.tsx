import { SITUATIONS, factsOf } from '../../engine/facts'
import type { Play } from '../../types/play'
import styles from './PlayFacts.module.css'

// The play's numbers in a strip, like the score bar on TV.
export function PlayFacts({ play }: { play: Play }) {
  return (
    <dl className={styles.facts}>
      {factsOf(play).map(({ label, value }) => (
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
