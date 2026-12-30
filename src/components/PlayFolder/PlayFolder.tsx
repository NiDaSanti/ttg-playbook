import { Link } from 'react-router'
import type { Play } from '../../types/play'
import { PlayDiagram } from '../PlayDiagram/PlayDiagram'
import styles from './PlayFolder.module.css'

type PlayFolderProps = { to: string; title: string; about: string; plays: Play[] }

// A few plays of one kind, with the first ones showing.
export function PlayFolder({ to, title, about, plays }: PlayFolderProps) {
  return (
    <Link className={styles.folder} to={to}>
      <span className={styles.top}>
        <span className={styles.title}>{title}</span>{' '}
        <span className={styles.count} aria-label={`${plays.length} ${plays.length === 1 ? 'play' : 'plays'}`}>
          {plays.length}
        </span>
      </span>
      <span className={styles.peek} aria-hidden="true">
        {plays.slice(0, 3).map((play) => (
          <span key={play.id}>
            <PlayDiagram play={play} />
          </span>
        ))}
      </span>
      <span className={styles.about}>{about}</span>
    </Link>
  )
}
