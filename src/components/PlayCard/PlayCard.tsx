import { Link } from 'react-router'
import { summaryOf } from '../../engine/facts'
import type { Play } from '../../types/play'
import { PlayDiagram } from '../PlayDiagram/PlayDiagram'
import styles from './PlayCard.module.css'

export function PlayCard({ play }: { play: Play }) {
  return (
    <Link className={styles.card} to={`/plays/${play.id}`}>
      <PlayDiagram play={play} />
      <span className={styles.name}>{play.name}</span>{' '}
      <span className={styles.summary}>{summaryOf(play)}</span>
    </Link>
  )
}
