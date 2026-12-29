import { Star } from 'lucide-react'
import { useState } from 'react'
import { gradeOf } from '../../engine/gauntlet'
import type { Score } from '../../engine/judge'
import styles from './Scoreboard.module.css'

const STARS = [1, 2, 3, 4, 5]

type ScoreboardProps = {
  // Nothing until the play has something to score.
  scores?: Score[]
  // The score once the drawing sits still. What changed is said about this one.
  settled?: Score[]
  isOffense: boolean
  // The look it's running against now.
  running?: string
  onOpen: () => void
}

// What's different from last time, in a few words.
function changeBetween(before: Score[], after: Score[], isOffense: boolean) {
  const won = after.filter(({ id, isWin }) => isWin && before.some((old) => old.id === id && !old.isWin))
  const lost = after.filter(({ id, isWin }) => !isWin && before.some((old) => old.id === id && old.isWin))
  const by = won.length - lost.length
  if (by === 0) return undefined
  const [first, ...rest] = by > 0 ? won : lost
  const verb = by > 0 ? (isOffense ? 'Now beats' : 'Now stops') : isOffense ? 'Lost to' : 'Gave up'
  return { by, text: `${verb} ${first.name}${rest.length > 0 ? ` and ${rest.length} more` : ''}` }
}

// The score while the play is being drawn: a light for everything the other team might do.
export function Scoreboard({ scores, settled, isOffense, running, onOpen }: ScoreboardProps) {
  const [last, setLast] = useState(settled)
  const [change, setChange] = useState<{ by: number; text: string; key: number }>()
  if (settled && settled !== last) {
    setLast(settled)
    const next = last && changeBetween(last, settled, isOffense)
    setChange(next && { ...next, key: (change?.key ?? 0) + 1 })
  }
  if (!scores || scores.length === 0) {
    return (
      <div className={`night ${styles.board} ${styles.off}`} data-scoreboard>
        {isOffense ? 'Give someone a route or the ball, and the score starts here.' : 'Give someone a job, and the score starts here.'}
      </div>
    )
  }
  const wins = scores.filter(({ isWin }) => isWin).length
  const { stars, title } = gradeOf(wins, scores.length)
  return (
    <button
      type="button"
      className={`night ${styles.board}`}
      data-scoreboard
      aria-label={`Score: ${isOffense ? 'beats' : 'stops'} ${wins} of ${scores.length}. ${title}. See them all.`}
      onClick={onOpen}
    >
      <span className={styles.stars} aria-hidden="true">
        {STARS.map((star) => (
          // A new key each time one lights up, so it pops again.
          <Star key={`${star} ${star <= stars}`} size={14} className={star <= stars ? styles.lit : ''} />
        ))}
      </span>
      <span className={styles.lights} aria-hidden="true">
        {scores.map(({ id, isWin }) => (
          <i key={id} data-win={isWin || undefined} data-running={id === running || undefined} />
        ))}
        {/* Gone as soon as something else changes. */}
        {settled && change && (
          <b key={change.key} className={change.by > 0 ? styles.up : styles.down}>
            <span>{change.by > 0 ? `+${change.by}` : `−${-change.by}`}</span> {change.text}
          </b>
        )}
      </span>
      <strong aria-hidden="true">
        {wins}
        <small>/{scores.length}</small>
      </strong>
    </button>
  )
}
