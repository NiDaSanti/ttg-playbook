import type { DrawnPoint, Position } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { pathLength } from './motion'

// Curved routes. A coach draws a few points. Between two of them the path can bend, and
// at each one the cut can be rounded. This turns that into many short straight pieces, so
// everything that plays a route works the same for a curved one.

// Yards between the pieces of a curve.
const PIECE = 0.8
// The most a rounded cut takes off each side of its point, in yards and as a share of that side.
const ROUND = 3.5
const SHARE = 0.45
// A bend smaller than this is a straight line, in yards.
const STRAIGHT = 0.6

const distance = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y)
export const between = (a: Position, b: Position): Position => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
// A curve can swing wider than its points, but not off what a play can hold.
const onField = ({ x, y }: Position): Position => ({
  x: Math.min(FIELD_WIDTH, Math.max(0, x)),
  y: Math.min(40, Math.max(-15, y)),
})

// Pieces of a curve that leaves toward `pull` and arrives from it. Leaves out the first point.
function curve(from: Position, pull: Position, to: Position): Position[] {
  const count = Math.max(4, Math.ceil((distance(from, pull) + distance(pull, to)) / PIECE))
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / count
    if (t === 1) return { x: to.x, y: to.y }
    const at = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c
    return onField({ x: at(from.x, pull.x, to.x), y: at(from.y, pull.y, to.y) })
  })
}

// Where to pull, so the curve goes right through `bend` halfway.
function through(from: Position, bend: Position, to: Position): Position[] {
  const middle = between(from, to)
  return curve(from, { x: 2 * bend.x - middle.x, y: 2 * bend.y - middle.y }, to)
}

// Takes `length` yards off the end of a line.
function trim(line: Position[], length: number): Position[] {
  const kept = [...line]
  let left = length
  while (kept.length > 1) {
    const [before, end] = kept.slice(-2)
    const piece = distance(before, end)
    if (piece > left) {
      const share = left / piece
      kept[kept.length - 1] = { x: end.x + (before.x - end.x) * share, y: end.y + (before.y - end.y) * share }
      break
    }
    left -= piece
    kept.pop()
  }
  return kept
}

// The whole way he runs, from where he starts.
export function curvedPath(start: Position, points: DrawnPoint[]): Position[] {
  const from = (i: number): Position => (i === 0 ? start : points[i - 1])
  const legs = points.map((point, i) => {
    const [a, b] = [from(i), { x: point.x, y: point.y }]
    return [{ x: a.x, y: a.y }, ...(point.bend ? through(a, point.bend, b) : [b])]
  })
  const lengths = legs.map(pathLength)
  const path: Position[] = [{ x: start.x, y: start.y }]
  legs.forEach((leg, i) => {
    const cut = (at: number) => (points[at]?.round && at + 1 < points.length ? Math.min(ROUND, lengths[at] * SHARE, lengths[at + 1] * SHARE) : 0)
    const [before, after] = [i > 0 ? cut(i - 1) : 0, cut(i)]
    const shorter = trim(trim(leg, after).reverse(), before).reverse()
    if (before > 0) path.push(...curve(path[path.length - 1], from(i), shorter[0]))
    path.push(...shorter.slice(1))
  })
  return path
}

export const isCurved = (points: DrawnPoint[]): boolean => points.some(({ bend, round }) => bend || round)

// Where a stretch can be grabbed to bend it: halfway along.
export const bendOf = (start: Position, points: DrawnPoint[], leg: number): Position =>
  points[leg].bend ?? between(points[leg - 1] ?? start, points[leg])

// Bends one stretch so it goes through `to`. Close to straight is straight.
export function setBend(start: Position, points: DrawnPoint[], leg: number, to: Position): DrawnPoint[] {
  const isStraight = distance(to, between(points[leg - 1] ?? start, points[leg])) < STRAIGHT
  return points.map((point, i) => (i === leg ? { ...point, bend: isStraight ? undefined : { x: to.x, y: to.y } } : point))
}

export const setRound = (points: DrawnPoint[], round: boolean): DrawnPoint[] =>
  points.map((point) => ({ ...point, round: round || undefined }))

export const straighten = (points: DrawnPoint[]): DrawnPoint[] => points.map((point) => ({ ...point, bend: undefined }))

// The places that say what kind of route it is: each point, and the middle of any big bend.
const BIG_BEND = 2
export function shapeOf(start: Position, points: DrawnPoint[]): Position[] {
  return [
    start,
    ...points.flatMap((point, i) => {
      const isBig = point.bend && distance(point.bend, between(points[i - 1] ?? start, point)) >= BIG_BEND
      return isBig && point.bend ? [point.bend, point] : [point]
    }),
  ]
}

// How far a curve can be from what a finger drew, in yards.
const CLOSE = 0.7
const SHORT = 1.5

// Turns a line drawn by hand into a few points and bends, so it can still be changed.
export function fitStroke(stroke: Position[], snap: (at: Position) => Position = (at) => at): DrawnPoint[] {
  const line = stroke.filter((point, i) => i === 0 || distance(point, stroke[i - 1]) > 0.05)
  if (pathLength(line) < SHORT) return []
  const round = ({ x, y }: Position): Position => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 })

  function fit(part: Position[]): DrawnPoint[] {
    const [from, to] = [part[0], part[part.length - 1]]
    const end = snap(to)
    const half = trim(part, pathLength(part) / 2)
    const middle = half[half.length - 1]
    const isBent = distance(middle, between(from, to)) >= STRAIGHT
    const drawn = [from, ...(isBent ? through(from, middle, to) : pieces(from, to))]
    const isClose = part.every((point) => drawn.some((other) => distance(point, other) < CLOSE))
    if (isClose || part.length < 5 || pathLength(part) < SHORT * 2) return [{ ...end, ...(isBent && { bend: round(middle) }) }]
    // Splits at the corner: the place farthest from a straight line.
    const length = distance(from, to)
    const away = part.map((point) =>
      length < 0.5
        ? distance(point, from)
        : Math.abs((to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x)) / length,
    )
    const at = Math.min(part.length - 3, Math.max(2, away.indexOf(Math.max(...away))))
    return [...fit(part.slice(0, at + 1)), ...fit(part.slice(at))]
  }
  return fit(line).filter((point, i, all) => distance(point, all[i - 1] ?? line[0]) > 0.4)
}

function pieces(from: Position, to: Position): Position[] {
  return curve(from, between(from, to), to)
}
