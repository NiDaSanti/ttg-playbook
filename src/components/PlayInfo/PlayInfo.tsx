import { Link } from 'react-router'
import { matchupsOf } from '../../data/plays'
import type { Play } from '../../types/play'
import styles from './PlayInfo.module.css'

// What the play is, who the quarterback throws to if a blitz comes, and which
// plays it beats and loses to.
export function PlayInfo({ play }: { play: Play }) {
  const hot = play.players.find((player) => player.id === play.hotReceiver)
  const { beats, losesTo } = matchupsOf(play)
  if (!hot && !play.description && !beats && !losesTo) return null

  return (
    <div className={styles.info}>
      {hot && (
        <p className={styles.hot}>
          <span className={styles.badge}>{hot.label}</span> Hot receiver
        </p>
      )}
      <div className={styles.text}>
        {play.description && <p className={styles.description}>{play.description}</p>}
        {(beats || losesTo) && (
          <p className={styles.matchups}>
            {beats && (
              <span>
                Beats <Link to={`/plays/${beats.id}`}>{beats.name}</Link>
              </span>
            )}
            {losesTo && (
              <span>
                Loses to <Link to={`/plays/${losesTo.id}`}>{losesTo.name}</Link>
              </span>
            )}
          </p>
        )}
      </div>
    </div>
  )
}
