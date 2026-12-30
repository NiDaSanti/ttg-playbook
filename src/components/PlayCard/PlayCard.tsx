import { Link, useLocation } from 'react-router'
import { summaryOf } from '../../engine/facts'
import type { Play } from '../../types/play'
import { PlayDiagram } from '../PlayDiagram/PlayDiagram'
import { StarButton } from '../StarButton/StarButton'
import styles from './PlayCard.module.css'

export function PlayCard({ play, page }: { play: Play; page: number }) {
  // So the play's back button returns to this same list.
  const { search } = useLocation()
  return (
    <div className={styles.card}>
      <Link className={styles.open} to={`/plays/${play.id}`} state={{ from: search }}>
        <span className={styles.name}>{play.name}</span>{' '}
        <PlayDiagram play={play} />
        <span className={styles.summary}>{summaryOf(play)}</span>
        <span className={styles.page} aria-label={`Page ${page}`}>
          {page}
        </span>
      </Link>
      <StarButton play={play} className={styles.star} />
    </div>
  )
}
