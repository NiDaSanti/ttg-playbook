import type { ReactNode } from 'react'
import { FIELD_WIDTH, VIEW_BACK, VIEW_FRONT, VIEW_HEIGHT, toSvg } from '../../engine/coords'
import styles from './Field.module.css'

// High school hash marks, in yards from the left sideline.
const HASHES = [17.8, 35.6]
const HASH_LENGTH = 0.67

const yards = Array.from({ length: VIEW_HEIGHT + 1 }, (_, i) => i - VIEW_BACK)
const yardLines = yards.filter((y) => y % 5 === 0 && y > -VIEW_BACK && y < VIEW_FRONT)
const hashYards = yards.filter((y) => y % 5 !== 0)

type FieldProps = {
  // Players and routes, drawn on top of the field.
  children?: ReactNode
}

export function Field({ children }: FieldProps) {
  return (
    <svg
      className={styles.field}
      viewBox={`0 0 ${FIELD_WIDTH} ${VIEW_HEIGHT}`}
      role="group"
      aria-label="Football field"
    >
      <rect className={styles.surface} width={FIELD_WIDTH} height={VIEW_HEIGHT} />
      {yardLines.map((yard) => {
        const { y } = toSvg({ x: 0, y: yard })
        return (
          <line
            key={yard}
            className={yard === 0 ? styles.scrimmage : styles.line}
            x1={0}
            x2={FIELD_WIDTH}
            y1={y}
            y2={y}
          />
        )
      })}
      {HASHES.flatMap((hash) =>
        hashYards.map((yard) => {
          const { x, y } = toSvg({ x: hash, y: yard })
          return (
            <line
              key={`${hash}-${yard}`}
              className={styles.line}
              x1={x - HASH_LENGTH / 2}
              x2={x + HASH_LENGTH / 2}
              y1={y}
              y2={y}
            />
          )
        }),
      )}
      {children}
    </svg>
  )
}
