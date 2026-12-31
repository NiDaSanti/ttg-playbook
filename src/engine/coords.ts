import type { Position } from '../types/play'

// The standard part of the field, in yards.
export const FIELD_WIDTH = 53.3
export const VIEW_BACK = 10
export const VIEW_FRONT = 25

// Football y points downfield (up), SVG y points down. This file is the only
// place that flips it. The line of scrimmage sits at SVG y = VIEW_FRONT.
export function toSvg({ x, y }: Position): Position {
  return { x, y: VIEW_FRONT - y }
}

// An area of the SVG, in yards.
export type View = { x: number; y: number; width: number; height: number }

// Room around the players for their markers and labels, and the closest the
// view may zoom in when a play has only a few players.
const VIEW_PADDING = 2.5
const MIN_VIEW_WIDTH = 36
const MIN_VIEW_HEIGHT = 18

// The smallest view that shows all of these positions. When it's wide enough for the
// whole field, the field sits in the middle.
export function viewAround(positions: Position[], fieldWidth?: number): View {
  if (positions.length === 0) return standardView([], fieldWidth)
  const points = positions.map(toSvg)
  const fit = (values: number[], min: number) => {
    const low = Math.min(...values) - VIEW_PADDING
    const high = Math.max(...values) + VIEW_PADDING
    const size = Math.max(min, high - low)
    return { from: (low + high - size) / 2, size }
  }
  const x = fit(points.map((point) => point.x), MIN_VIEW_WIDTH)
  const y = fit(points.map((point) => point.y), MIN_VIEW_HEIGHT)
  const left = fieldWidth && x.size >= fieldWidth ? (fieldWidth - x.size) / 2 : x.from
  return { x: left, y: y.from, width: x.size, height: y.size }
}

// The full width and standard depth, stretched if a play goes deeper.
export function standardView(positions: Position[], fieldWidth = FIELD_WIDTH): View {
  const ys = positions.map((position) => position.y)
  const front = Math.max(VIEW_FRONT, ...ys.map((y) => y + VIEW_PADDING))
  const back = Math.min(-VIEW_BACK, ...ys.map((y) => y - VIEW_PADDING))
  return { x: 0, y: toSvg({ x: 0, y: front }).y, width: fieldWidth, height: front - back }
}

// The parts of the field's getScreenCTM() we need: its scale and offset.
type ScreenMatrix = { a: number; d: number; e: number; f: number }

// Turns a touch or mouse position into yards.
export function screenToField(clientX: number, clientY: number, matrix: ScreenMatrix): Position {
  return {
    x: (clientX - matrix.e) / matrix.a,
    y: VIEW_FRONT - (clientY - matrix.f) / matrix.d,
  }
}

// The SVG transform that places a marker at a field position.
export function toTransform(position: Position): string {
  const { x, y } = toSvg(position)
  return `translate(${x} ${y})`
}
