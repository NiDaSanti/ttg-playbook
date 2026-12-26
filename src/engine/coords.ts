import type { Position } from '../types/play'

// The part of the field on screen, in yards.
export const FIELD_WIDTH = 53.3
export const VIEW_BACK = 10
export const VIEW_FRONT = 25
export const VIEW_HEIGHT = VIEW_BACK + VIEW_FRONT

// Football y points downfield (up), SVG y points down. This file is the only
// place that flips it. The line of scrimmage sits at SVG y = VIEW_FRONT.
export function toSvg({ x, y }: Position): Position {
  return { x, y: VIEW_FRONT - y }
}

type Box = { left: number; top: number; width: number; height: number }

// Turns a touch or mouse position into yards. `box` is the field's
// getBoundingClientRect().
export function screenToField(clientX: number, clientY: number, box: Box): Position {
  return {
    x: ((clientX - box.left) / box.width) * FIELD_WIDTH,
    y: VIEW_FRONT - ((clientY - box.top) / box.height) * VIEW_HEIGHT,
  }
}

// The SVG transform that places a marker at a field position.
export function toTransform(position: Position): string {
  const { x, y } = toSvg(position)
  return `translate(${x} ${y})`
}
