import { Link } from 'react-router'
import { matchupsOf } from '../../data/plays'
import type { Play } from '../../types/play'
import styles from './PlayInfo.module.css'

// What the play is, who to watch (the throw if a blitz comes, or the runner), and
// which plays it beats and loses to.
export function PlayInfo({ play }: { play: Play }) {
  const target = play.players.find((player) => player.id === play.passTo)
  const hot = play.players.find((player) => player.id === play.hotReceiver)
  const carrier = play.players.find((player) => player.id === play.ballCarrier)
  const watched = target ?? hot ?? carrier
  const { beats, losesTo } = matchupsOf(play)
  if (!watched && !play.description && !beats && !losesTo) return null

  return (
    <div className={styles.info}>
      {watched && (
        <p className={styles.hot}>
          <span className={styles.badge}>{watched.label}</span>{' '}
          {target ? 'Gets the pass' : hot ? 'Hot route' : 'Ball carrier'}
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
