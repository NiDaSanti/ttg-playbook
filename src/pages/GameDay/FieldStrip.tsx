import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { spotName, type GameField, type Placed } from '../../engine/drive'
import type { Side } from '../../types/play'
import styles from './FieldStrip.module.css'

// Each end zone, in yards.
const END = 10

type FieldStripProps = {
  field: GameField
  side: Side
  now: Placed
  // Where the play ended. Left out before the snap, when the ball itself is being placed.
  end?: number
  // Called while a finger is moving, then once more when it lets go.
  onBall: (spot: number, isDone: boolean) => void
  // Moves the first down line. Left out when it can't be.
  onLine?: (spot: number, isDone: boolean) => void
}

// The whole field on its side. Our goal is always on the left, so when the other team has the
// ball, it goes left.
export function FieldStrip({ field, side, now, end, onBall, onLine }: FieldStripProps) {
  const grass = useRef<HTMLDivElement>(null)
  const [moving, setMoving] = useState<'ball' | 'line'>()
  const { length } = field
  const total = length + END * 2
  const isOurs = side === 'offense'
  const turn = (spot: number) => (isOurs ? spot : length - spot)
  const across = (spot: number) => ((turn(spot) + END) / total) * 100
  const ball = end ?? now.spot
  const line = now.spot + now.distance
  const [low, high] = [across(now.spot), across(ball)].sort((a, b) => a - b)
  const every = Array.from({ length: length / 10 - 1 }, (_, i) => (i + 1) * 10)

  // After a play the ball can go all the way in.
  const limit = (spot: number) => Math.min(end === undefined ? length - 1 : length, Math.max(1, spot))

  function move(event: PointerEvent, what: 'ball' | 'line', isDone: boolean) {
    const box = grass.current!.getBoundingClientRect()
    const spot = turn(Math.round(((event.clientX - box.left) / box.width) * total - END))
    if (what === 'line') onLine?.(Math.min(length, Math.max(now.spot + 1, spot)), isDone)
    else onBall(limit(spot), isDone)
  }

  function handleDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const what = onLine && (event.target as Element).closest('[data-line]') ? 'line' : 'ball'
    event.currentTarget.setPointerCapture(event.pointerId)
    setMoving(what)
    move(event, what, false)
  }

  // One yard to the left or right on the screen.
  const nudge = (by: number) => onBall(limit(ball + (isOurs ? by : -by)), true)

  function handleKey(event: KeyboardEvent) {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[event.key]
    if (!by) return
    event.preventDefault()
    nudge(by)
  }

  return (
    <div className={`night ${styles.strip}`}>
      <button type="button" className={styles.nudge} aria-label="Ball one yard left" onClick={() => nudge(-1)}>
        <ChevronLeft aria-hidden />
      </button>
      <div
        ref={grass}
        className={styles.grass}
        onPointerDown={handleDown}
        onPointerMove={(event) => moving && move(event, moving, false)}
        onPointerUp={(event) => {
          if (moving) move(event, moving, true)
          setMoving(undefined)
        }}
        onPointerCancel={() => setMoving(undefined)}
      >
        <span className={`${styles.zone} ${styles.ours}`} style={{ width: `${(END / total) * 100}%` }}>
          Us
        </span>
        <span className={`${styles.zone} ${styles.theirs}`} style={{ width: `${(END / total) * 100}%` }}>
          Them
        </span>
        {every.map((yard) => (
          <span key={yard} className={styles.yard} style={{ left: `${((yard + END) / total) * 100}%` }}>
            {Math.min(yard, length - yard)}
          </span>
        ))}
        {end !== undefined && <span className={`${styles.gain} ${end < now.spot ? styles.loss : ''}`} style={{ left: `${low}%`, width: `${high - low}%` }} />}
        <span className={styles.scrimmage} style={{ left: `${across(now.spot)}%` }} />
        {/* At the goal line there's nothing to see, but it can still be pulled back. */}
        {(line < length || onLine) && (
          <span className={styles.line} style={{ left: `${across(line)}%` }}>
            {onLine && <i data-line />}
          </span>
        )}
        <span
          className={`${styles.ball} ${moving === 'ball' ? styles.held : ''}`}
          style={{ left: `${across(ball)}%` }}
          role="slider"
          tabIndex={0}
          aria-label={end === undefined ? 'Where the ball is' : 'Where the play ended'}
          aria-valuemin={1}
          aria-valuemax={length}
          aria-valuenow={ball}
          aria-valuetext={ball >= length ? 'In the end zone' : spotName(ball, side, field)}
          onKeyDown={handleKey}
        >
          <svg viewBox="-12 -8 24 16" aria-hidden="true">
            <path d="M-11 0Q-5 -7 0 -7T11 0Q5 7 0 7T-11 0Z" />
            <path d="M-4 0H4M-2 -2V2M0 -2V2M2 -2V2" />
          </svg>
        </span>
      </div>
      <button type="button" className={styles.nudge} aria-label="Ball one yard right" onClick={() => nudge(1)}>
        <ChevronRight aria-hidden />
      </button>
    </div>
  )
}
