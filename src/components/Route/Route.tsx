import { useId } from 'react'
import { toSvg } from '../../engine/coords'
import type { PathPoint } from '../../types/play'
import styles from './Route.module.css'

export function Route({ path }: { path: PathPoint[] }) {
  const arrowId = useId()
  if (path.length < 2) return null

  const points = path
    .map((point) => {
      const { x, y } = toSvg(point)
      return `${x},${y}`
    })
    .join(' ')

  return (
    <>
      <marker
        id={arrowId}
        viewBox="0 0 10 10"
        refX={5}
        refY={5}
        markerWidth={5}
        markerHeight={5}
        orient="auto"
      >
        <path className={styles.arrow} d="M0 0 L10 5 L0 10 z" />
      </marker>
      <polyline className={styles.route} points={points} markerEnd={`url(#${arrowId})`} />
    </>
  )
}
