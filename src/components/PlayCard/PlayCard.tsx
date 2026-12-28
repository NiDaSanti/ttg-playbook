import { Link } from 'react-router'
import { summaryOf } from '../../engine/facts'
import type { Play } from '../../types/play'
import { PlayDiagram } from '../PlayDiagram/PlayDiagram'
import styles from './PlayCard.module.css'

export function PlayCard({ play, page }: { play: Play; page: number }) {
  return (
    <Link className={styles.card} to={`/plays/${play.id}`}>
      <span className={styles.name}>{play.name}</span>{' '}
      <PlayDiagram play={play} />
      <span className={styles.summary}>{summaryOf(play)}</span>
      <span className={styles.page} aria-label={`Page ${page}`}>
        {page}
      </span>
    </Link>
  )
}
