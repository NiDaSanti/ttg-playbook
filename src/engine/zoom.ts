import type { View } from './coords'

export const MAX_ZOOM = 4

type Point = { x: number; y: number }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function zoomOf(whole: View, view: View): number {
  return whole.width / view.width
}

// Moves a view back inside the whole one, so the play can't get lost off screen.
function inside(whole: View, view: View): View {
  return {
    ...view,
    x: clamp(view.x, whole.x, whole.x + whole.width - view.width),
    y: clamp(view.y, whole.y, whole.y + whole.height - view.height),
  }
}

export function panView(whole: View, view: View, dx: number, dy: number): View {
  return inside(whole, { ...view, x: view.x + dx, y: view.y + dy })
}

// Zooms by a factor around a point of the SVG, which stays where it is on screen.
export function zoomView(whole: View, view: View, factor: number, around: Point): View {
  const zoom = clamp(zoomOf(whole, view) * factor, 1, MAX_ZOOM)
  const change = zoom / zoomOf(whole, view)
  return inside(whole, {
    x: around.x - (around.x - view.x) / change,
    y: around.y - (around.y - view.y) / change,
    width: whole.width / zoom,
    height: whole.height / zoom,
  })
}
