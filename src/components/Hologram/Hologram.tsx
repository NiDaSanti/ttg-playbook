import { FIELD_WIDTH } from '../../engine/coords'
import type { Play } from '../../types/play'
import styles from './Hologram.module.css'

const TOP = 27
const BOTTOM = -9
const every = (step: number, from: number, to: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

type HologramProps = { play: Play; className?: string }

// A play drawn in light on a floor that tilts away. Only for looking at.
export function Hologram({ play, className = '' }: HologramProps) {
  const width = play.fieldWidth ?? FIELD_WIDTH
  const offense = play.players.filter(({ side }) => side === 'offense')
  const moving = offense.filter(({ path }) => path.length > 1)
  const first = play.passTo ?? play.hotReceiver ?? play.reads?.[0]
  // Downfield is up, and an SVG counts down.
  const line = (path: { x: number; y: number }[]) => path.map(({ x, y }) => `${x},${-y}`).join(' ')

  return (
    <div className={`${styles.space} ${className}`} aria-hidden="true">
      <svg className={styles.floor} viewBox={`-4 ${-TOP} ${width + 8} ${TOP - BOTTOM}`}>
        <g className={styles.grid}>
          {every(5, BOTTOM + 4, TOP).map((y) => (
            <line key={`y${y}`} x1={-4} x2={width + 4} y1={-y} y2={-y} />
          ))}
          {every(width / 10, 0, width).map((x) => (
            <line key={`x${x}`} x1={x} x2={x} y1={-TOP} y2={-BOTTOM} />
          ))}
        </g>
        <line className={styles.scrimmage} x1={-4} x2={width + 4} y1={0} y2={0} />
        {moving.map(({ id, path, pathType }, i) => (
          <g
            key={id}
            className={id === first ? styles.hot : pathType === 'block' ? styles.block : styles.route}
            style={{ animationDelay: `${i * 90}ms` }}
          >
            <polyline className={styles.haze} points={line(path)} />
            <polyline className={styles.beam} points={line(path)} />
            {pathType !== 'block' && (
              <polyline className={styles.pulse} points={line(path)} pathLength={1} style={{ animationDelay: `${i * -0.7}s` }} />
            )}
          </g>
        ))}
        {offense.map(({ id, start }) => (
          <g key={id} className={id === first ? styles.hot : styles.player}>
            <circle className={styles.ring} cx={start.x} cy={-start.y} r={1.15} />
            <circle className={styles.core} cx={start.x} cy={-start.y} r={0.5} />
          </g>
        ))}
      </svg>
    </div>
  )
}
