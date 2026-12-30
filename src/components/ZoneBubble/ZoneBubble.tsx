import { toTransform } from '../../engine/coords'
import type { Zone } from '../../engine/zones'
import type { Position } from '../../types/play'
import styles from './ZoneBubble.module.css'

type ZoneBubbleProps = {
  zone: Zone
  // Someone else's position is being studied.
  quiet?: boolean
  // This one is.
  picked?: boolean
}

// A loop with its corners rounded off: it goes through the middle of each side, and bends at the
// corners.
function smooth(corners: Position[]): string {
  const middles = corners.map((corner, i) => {
    const next = corners[(i + 1) % corners.length]
    return { x: (corner.x + next.x) / 2, y: (corner.y + next.y) / 2 }
  })
  const last = middles[middles.length - 1]
  return `M${last.x} ${last.y}${corners.map(({ x, y }, i) => `Q${x} ${y} ${middles[i].x} ${middles[i].y}`).join('')}Z`
}

// The area a zone defender is responsible for.
export function ZoneBubble({ zone, quiet = false, picked = false }: ZoneBubbleProps) {
  const { center, kind, name, rx, ry } = zone
  return (
    <g
      className={`${styles.zone} ${styles[kind]} ${quiet ? styles.quiet : ''} ${picked ? styles.picked : ''}`}
      data-zone={zone.playerId}
      transform={toTransform(center)}
    >
      {zone.outline ? <path className={styles.area} d={smooth(zone.outline.map(({ x, y }) => ({ x: x - center.x, y: center.y - y })))} /> : <ellipse className={styles.area} rx={rx} ry={ry} />}
      {/* High in the bubble, since defenders line up in front of their zones. */}
      <text className={styles.name} y={1 - ry}>
        {name}
      </text>
    </g>
  )
}
