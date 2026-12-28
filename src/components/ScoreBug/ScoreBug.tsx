import styles from './ScoreBug.module.css'

type ScoreBugProps = { side: string; down: string; redZone: boolean }

// The situation, the way a broadcast shows it.
export function ScoreBug({ side, down, redZone }: ScoreBugProps) {
  return (
    <p className={`night ${styles.bug}`}>
      <span className={styles.team}>T.T.G</span>{' '}
      <span className={styles.side}>{side}</span>{' '}
      <strong className={`${styles.down} ${redZone ? styles.red : ''}`}>
        {down}
        {redZone && <span>Red zone</span>}
      </strong>
    </p>
  )
}
