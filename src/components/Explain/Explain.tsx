import { useMemo } from 'react'
import { explain } from '../../engine/explain'
import type { Play } from '../../types/play'
import styles from './Explain.module.css'

// How the play works, in a few short parts.
export function Explain({ play }: { play: Play }) {
  const parts = useMemo(() => explain(play), [play])
  if (parts.length === 0) return null
  return (
    <dl className={styles.parts}>
      {parts.map(({ title, text }) => (
        <div key={title}>
          <dt>{title}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  )
}
