import { useId } from 'react'
import { toSvg } from '../../engine/coords'
import type { Player, Position } from '../../types/play'
import styles from './Route.module.css'

type RouteProps = {
  path: Position[]
  type?: Player['pathType']
  // Drawn heavier.
  hot?: boolean
}

export function Route({ path, type = 'route', hot = false }: RouteProps) {
  const endId = useId()
  if (path.length < 2) return null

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
        markerWidth={5}
        markerHeight={5}
        orient="auto"
      >
        {type === 'block' ? (
          <path className={styles.bar} d="M5 0 V10" />
        ) : (
          <path className={styles.arrow} d="M0 0 L10 5 L0 10 z" />
        )}
      </marker>
      <polyline className={`${styles[type]} ${hot ? styles.hot : ''}`} points={points} markerEnd={`url(#${endId})`} />
    </>
  )
}
