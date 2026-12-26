import type { Play } from '../../types/play'
import styles from './PlayInfo.module.css'

// What the play is, and who the quarterback throws to if a blitz comes.
export function PlayInfo({ play }: { play: Play }) {
  const hot = play.players.find((player) => player.id === play.hotReceiver)
  if (!hot && !play.description) return null

  return (
    <div className={styles.info}>
      {hot && (
        <p className={styles.hot}>
          <span className={styles.badge}>{hot.label}</span> Hot receiver
        </p>
      )}
      {play.description && <p className={styles.description}>{play.description}</p>}
    </div>
  )
}
