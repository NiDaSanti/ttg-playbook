import { useId } from 'react'
import { toSvg } from '../../engine/coords'
import { pathLength } from '../../engine/motion'
import type { Player, Position } from '../../types/play'
import styles from './Route.module.css'

// A shorter path, in yards, gets a smaller arrow so it doesn't cover the player.
const SHORT = 3

type RouteProps = {
  path: Position[]
  type?: Player['pathType']
  // Drawn heavier, in the highlight color.
  watch?: boolean
  // Someone else's position is being studied.
  quiet?: boolean
}

export function Route({ path, type = 'route', watch = false, quiet = false }: RouteProps) {
  const endId = useId()
  if (path.length < 2) return null

  const endSize = pathLength(path) < SHORT ? 3.5 : 7
  const points = path
    .map((point) => {
      const { x, y } = toSvg(point)
      return `${x},${y}`
    })
    .join(' ')

  // Routes end in an arrow, blocks end in a flat bar.
  return (
    <>
      <marker
        id={endId}
        viewBox="0 0 10 10"
        refX={5}
        refY={5}
        markerWidth={endSize}
        markerHeight={endSize}
        orient="auto"
      >
        {type === 'block' ? (
          <path className={styles.bar} d="M5 0 V10" />
        ) : (
          <path className={`${styles.arrow} ${watch ? styles.watch : ''}`} d="M0 1 L10 5 L0 9 L2 5 z" />
        )}
      </marker>
      <polyline className={`${styles[type]} ${watch ? styles.watch : ''} ${quiet ? styles.quiet : ''}`} points={points} markerEnd={`url(#${endId})`} />
    </>
  )
}
