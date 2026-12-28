import { toTransform } from '../../engine/coords'
import type { Zone } from '../../engine/zones'
import styles from './ZoneBubble.module.css'

type ZoneBubbleProps = {
  zone: Zone
  // Someone else's position is being studied.
  quiet?: boolean
  // This one is.
  picked?: boolean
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
      <ellipse className={styles.area} rx={rx} ry={ry} />
      {/* High in the bubble, since defenders line up in front of their zones. */}
      <text className={styles.name} y={1 - ry}>
        {name}
      </text>
    </g>
  )
}
