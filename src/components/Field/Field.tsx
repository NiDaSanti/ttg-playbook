import { useId, type ComponentProps, type ReactNode } from 'react'
import turf from '../../assets/turf.webp'
import { FIELD_WIDTH, toSvg, type View } from '../../engine/coords'
import { SCHOOL_HASHES, formatOf } from '../../engine/league'
import { useLeague } from '../../store/league'
import styles from './Field.module.css'

const TICK = 0.67
// Drawn well past the view, so there is always field to fill the screen.
const BACK = 60
const FRONT = 80
const APRON = 80
// The ball sits on the offense's own 40, so the painted numbers have a place.
const BALL_ON = 40
const NUMBERS_FROM_SIDELINE = 8
// How much field one copy of the grass picture covers, in yards.
const TURF = 14

const yards = Array.from({ length: BACK + FRONT - 1 }, (_, i) => i + 1 - BACK)
const END_ZONE = 10
const top = toSvg({ x: 0, y: FRONT }).y
const height = FRONT + BACK

// Where the ball really is. Then the field has its goal lines and end zones, and ends there.
type Place = {
  // Yards from the goal line behind the offense, and from one goal line to the other.
  spot: number
  length: number
  // Whether the offense is us, for the names in the end zones.
  isOurs: boolean
}

// The paint, in yards from the ball.
function paintAt(place?: Place) {
  const spot = place?.spot ?? BALL_ON
  const length = place?.length ?? 100
  const inPlay = place ? yards.filter((yard) => yard + spot > 0 && yard + spot < length) : yards
  const lines = inPlay.filter((yard) => (yard + spot) % 5 === 0)
  return {
    lines,
    ticks: inPlay.filter((yard) => (yard + spot) % 5 !== 0),
    bands: lines.filter((yard) => (yard + spot) % 10 === 0),
    numbers: lines
      .map((yard) => ({ yard, number: Math.min(spot + yard, length - spot - yard) }))
      .filter(({ number }) => number >= 10 && number % 10 === 0),
  }
}
const PRACTICE = paintAt()

type FieldProps = ComponentProps<'svg'> & {
  // The area that must be visible. The field fills its container around it.
  view: View
  // Sideline to sideline, in yards.
  fieldWidth?: number
  // Yards to a first down. Left out, it's the team's own.
  firstDown?: number
  // Yards from the sideline to the hash marks. Left out, they're the team's own.
  hashes?: number
  // Where the ball is in a game. Left out, it's somewhere in the middle, like on a whiteboard.
  place?: Place
  // Leaves out the small marks and sidelines, for small drawings.
  simple?: boolean
  // Whatever moves. It gets a layer of its own, so the browser doesn't paint the whole field again
  // for every frame.
  over?: ReactNode
}

// Both goal lines, the paint behind them, and nothing past that.
function EndZones({ place: { spot, length, isOurs }, width }: { place: Place; width: number }) {
  const at = (yard: number) => toSvg({ x: 0, y: yard }).y
  return [
    { goal: length - spot, isAhead: true },
    { goal: -spot, isAhead: false },
  ].map(({ goal, isAhead }) => {
    const isUs = isOurs !== isAhead
    // The line farther up the drawing comes first.
    const from = at(isAhead ? goal + END_ZONE : goal)
    return (
      <g key={String(isAhead)}>
        <rect className={isUs ? styles.us : styles.them} x={0} y={from} width={width} height={END_ZONE} />
        <text className={styles.endName} x={width / 2} y={from + END_ZONE / 2} aria-hidden="true">
          {isUs ? 'Us' : 'Them'}
        </text>
        <rect className={styles.past} x={-APRON} y={isAhead ? from - APRON : from + END_ZONE} width={width + APRON * 2} height={APRON} />
        <path className={styles.goalLine} d={`M0 ${at(goal)}h${width}`} />
      </g>
    )
  })
}

// Children are the players and routes, drawn on top of the field.
export function Field({
  children,
  className = '',
  fieldWidth = FIELD_WIDTH,
  simple = false,
  firstDown: ownFirstDown,
  hashes: ownHashes,
  place,
  view,
  over,
  ...props
}: FieldProps) {
  const league = useLeague((state) => state.league)
  const firstDown = ownFirstDown ?? league.firstDown
  const hash = ownHashes ?? formatOf(league)?.hashes ?? SCHOOL_HASHES
  // Hash marks and numbers sit where they do on a full field, so others go without.
  const isFull = fieldWidth === FIELD_WIDTH
  // Where each column of one-yard marks starts.
  const tickColumns = [
    0.5,
    ...(isFull ? [hash, fieldWidth - hash].map((x) => x - TICK / 2) : []),
    fieldWidth - 0.5 - TICK,
  ]
  const { lines, ticks, bands, numbers } = place ? paintAt(place) : PRACTICE
  const lightId = useId()
  const turfId = useId()
  // Small drawings run edge to edge instead of showing out of bounds.
  const left = simple ? -APRON : 0
  const width = fieldWidth - left * 2
  const viewBox = `${view.x} ${view.y} ${view.width} ${view.height}`
  const field = (
    <svg
      {...props}
      className={`${styles.field} ${className}`}
      viewBox={viewBox}
      role="group"
      aria-label="Football field"
    >
      <pattern id={turfId} width={TURF} height={TURF} patternUnits="userSpaceOnUse">
        <image href={turf} width={TURF} height={TURF} preserveAspectRatio="none" />
      </pattern>
      <rect
        className={styles.apron}
        x={-APRON}
        y={top}
        width={fieldWidth + APRON * 2}
        height={height}
      />
      <rect className={styles.surface} x={left} y={top} width={width} height={height} />
      <rect
        x={-APRON}
        y={top}
        width={fieldWidth + APRON * 2}
        height={height}
        fill={`url(#${turfId})`}
        className={styles.grass}
      />
      {!simple &&
        [-APRON, fieldWidth].map((x) => (
          <rect key={x} className={styles.outside} x={x} y={top} width={APRON} height={height} />
        ))}
      {/* Every other 5 yards is shaded, like a mowed field. */}
      {bands.map((yard) => (
        <rect key={yard} className={styles.band} x={left} y={toSvg({ x: 0, y: yard }).y} width={width} height={5} />
      ))}
      {place && <EndZones place={place} width={fieldWidth} />}
      {!simple && (
        <>
          {/* Stadium light, brightest around the ball. */}
          <radialGradient
            id={lightId}
            gradientUnits="userSpaceOnUse"
            cx={fieldWidth / 2}
            cy={toSvg({ x: 0, y: 6 }).y}
            r={46}
          >
            <stop className={styles.light} offset="0" stopOpacity="0.2" />
            <stop className={styles.light} offset="0.45" stopOpacity="0.06" />
            <stop className={styles.dusk} offset="1" stopOpacity="0.42" />
          </radialGradient>
          {(isFull || place) && numbers.map(({ yard, number }) =>
            // Each number faces its own sideline.
            [NUMBERS_FROM_SIDELINE, fieldWidth - NUMBERS_FROM_SIDELINE].map((x, i) => (
              <text
                key={`${yard}-${i}`}
                className={styles.number}
                transform={`translate(${x} ${toSvg({ x, y: yard }).y}) rotate(${i ? -90 : 90})`}
                aria-hidden="true"
              >
                {number}
              </text>
            )),
          )}
        </>
      )}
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
      {[
        { yard: 0, className: styles.scrimmage },
        { yard: firstDown, className: styles.firstDown },
      ].map(({ yard, className }) => {
        const d = `M${left} ${toSvg({ x: 0, y: yard }).y}h${width}`
        return (
          <g key={yard}>
            <path className={`${className} ${styles.glow}`} d={d} />
            <path className={className} d={d} />
          </g>
        )
      })}
      {!simple && (
        <path
          className={styles.sideline}
          d={`M-0.9 ${top}v${height}M${fieldWidth + 0.9} ${top}v${height}`}
        />
      )}
      {/* The light falls on the paint too. */}
      {!simple && (
        <rect
          x={-APRON}
          y={top}
          width={fieldWidth + APRON * 2}
          height={height}
          fill={`url(#${lightId})`}
        />
      )}
      {children}
    </svg>
  )
  if (!over) return field
  return (
    <>
      {field}
      <svg className={styles.over} viewBox={viewBox} role="group" aria-label="Players">
        {over}
      </svg>
    </>
  )
}
