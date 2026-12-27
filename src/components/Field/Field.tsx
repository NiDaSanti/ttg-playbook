import type { ComponentProps } from 'react'
import { FIELD_WIDTH, toSvg, type View } from '../../engine/coords'
import styles from './Field.module.css'

// High school hash marks, in yards from the left sideline.
const HASHES = [17.8, 35.6]
const TICK = 0.67
// Drawn well past the view, so there is always field to fill the screen.
const BACK = 60
const FRONT = 80
const APRON = 80

const yards = Array.from({ length: BACK + FRONT - 1 }, (_, i) => i + 1 - BACK)
const lines = yards.filter((yard) => yard % 5 === 0)
const ticks = yards.filter((yard) => yard % 5 !== 0)
const top = toSvg({ x: 0, y: FRONT }).y
const height = FRONT + BACK

type FieldProps = ComponentProps<'svg'> & {
  // The area that must be visible. The field fills its container around it.
  view: View
  // Leaves out the small marks and sidelines, for small drawings.
  simple?: boolean
}

// Children are the players and routes, drawn on top of the field.
export function Field({ children, className = '', simple = false, view, ...props }: FieldProps) {
  // Where each column of one-yard marks starts.
  const tickColumns = [
    0.5,
    ...HASHES.map((hash) => hash - TICK / 2),
    FIELD_WIDTH - 0.5 - TICK,
  ]
  // Small drawings run edge to edge instead of showing out of bounds.
  const left = simple ? -APRON : 0
  const width = FIELD_WIDTH - left * 2
  return (
    <svg
      {...props}
      className={`${styles.field} ${className}`}
      viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
      role="group"
      aria-label="Football field"
    >
      <rect
        className={styles.apron}
        x={-APRON}
        y={top}
        width={FIELD_WIDTH + APRON * 2}
        height={height}
      />
      <rect className={styles.surface} x={left} y={top} width={width} height={height} />
      {/* Every other 5 yards is shaded, like a mowed field. */}
      {lines
        .filter((yard) => yard % 10 === 0)
        .map((yard) => (
          <rect
            key={yard}
            className={styles.band}
            x={left}
            y={toSvg({ x: 0, y: yard }).y}
            width={width}
            height={5}
          />
        ))}
      {!simple &&
        tickColumns.map((x) => (
          <path
            key={x}
            className={styles.line}
            d={ticks.map((yard) => `M${x} ${toSvg({ x, y: yard }).y}h${TICK}`).join('')}
          />
        ))}
      <path
        className={styles.line}
        d={lines.map((yard) => `M${left} ${toSvg({ x: 0, y: yard }).y}h${width}`).join('')}
      />
      <path
        className={styles.scrimmage}
        d={`M${left} ${toSvg({ x: 0, y: 0 }).y}h${width}`}
      />
      {!simple && (
        <path
          className={styles.sideline}
          d={`M0 ${top}v${height}M${FIELD_WIDTH} ${top}v${height}`}
        />
      )}
      {children}
    </svg>
  )
}
