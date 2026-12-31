import { Link } from 'react-router'
import { PlayDiagram } from '../../components/PlayDiagram/PlayDiagram'
import { matchupsOf, plays } from '../../data/plays'
import { summaryOf } from '../../engine/facts'
import type { Play, Side } from '../../types/play'
import styles from './Answers.module.css'

// For each of the 20 plays drawn by hand: what to call against it, and what to stay out of.
export function Answers({ side }: { side: Side }) {
  return (
    <ul className={styles.sheet}>
      {plays
        .filter(({ category }) => category !== side)
        .map((play) => (
          <Matchup key={play.id} play={play} />
        ))}
    </ul>
  )
}

function Matchup({ play }: { play: Play }) {
  const { beats, losesTo } = matchupsOf(play)
  return (
    <li className={styles.matchup}>
      <div className={styles.them}>
        <PlayDiagram play={play} />
      </div>
      <div className={styles.text}>
        <p className={styles.label}>
          They {play.category === 'defense' ? 'show' : 'run'}
        </p>
        <h2 className={styles.name}>
          <Link to={`/plays/${play.id}`}>{play.name}</Link>
        </h2>
        <p className={styles.summary}>{summaryOf(play)}</p>
      </div>
      <div className={styles.answers}>
        {losesTo && (
          <Link className={styles.call} to={`/plays/${losesTo.id}`}>
            <span>Call</span> <strong>{losesTo.name}</strong>
          </Link>
        )}
        {beats && (
          <Link className={styles.avoid} to={`/plays/${beats.id}`}>
            <span>Avoid</span> <strong>{beats.name}</strong>
          </Link>
        )}
      </div>
    </li>
  )
}
