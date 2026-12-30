import { Star } from 'lucide-react'
import { useStarred } from '../../store/starred'
import type { Play } from '../../types/play'
import styles from './StarButton.module.css'

// Keeps a play close by, in the Starred folder.
export function StarButton({ play, className = '' }: { play: Play; className?: string }) {
  const isStarred = useStarred(({ starred }) => starred.includes(play.id))
  const toggle = useStarred((state) => state.toggle)
  return (
    <button
      type="button"
      className={`${styles.star} ${className}`}
      aria-label={`Star ${play.name}`}
      aria-pressed={isStarred}
      onClick={() => {
        if (!toggle(play.id)) window.alert("Your browser wouldn't save the star.")
      }}
    >
      <Star size={20} aria-hidden />
    </button>
  )
}
