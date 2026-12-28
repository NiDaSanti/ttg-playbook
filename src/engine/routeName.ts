import type { Player, Position } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { shapeOf } from './curve'

export type RouteName =
  | 'Hitch' | 'Slant' | 'Out' | 'In' | 'Curl' | 'Comeback' | 'Post' | 'Corner' | 'Go' | 'Drag' | 'Flat' | 'Quick out' | 'Wheel' | 'Angle'

// Names a route from its shape, so a drawn one is called what a coach would call it.
// Left out when it doesn't look like any of them.
export function routeName(
  { side, group, start, path, drawn, pathType }: Pick<Player, 'side' | 'group' | 'start' | 'path' | 'drawn' | 'pathType'>,
  fieldWidth = FIELD_WIDTH,
): RouteName | undefined {
  if (side !== 'offense' || group === 'QB' || pathType === 'block') return undefined
  const points = (drawn ? shapeOf(start, drawn) : path).reduce<Position[]>((kept, point) => {
    const last = kept.at(-1)
    return !last || Math.hypot(point.x - last.x, point.y - last.y) > 0.6 ? [...kept, point] : kept
  }, [])
  if (points.length < 2) return undefined
  const end = points[points.length - 1]
  const turn = points[points.length - 2]
  const inside = start.x < fieldWidth / 2 ? 1 : -1
  const across = (end.x - turn.x) * inside
  const up = end.y - turn.y

  if (group === 'RB') {
    const wide = Math.abs(end.x - start.x)
    if (wide >= 6 && end.y >= 10) return 'Wheel'
    if (wide >= 6 && end.y <= 4) return 'Flat'
    const isBack = points.length > 2 && (turn.x - start.x) * (end.x - turn.x) < 0
    return isBack && end.y > 2 ? 'Angle' : undefined
  }
  if (points.length === 2) {
    if (Math.abs(across) < up * 0.35) return end.y >= 12 ? 'Go' : undefined
    if (across >= 8 && end.y <= 7) return 'Drag'
    return across <= -3 && end.y <= 4 ? 'Flat' : undefined
  }
  if (Math.abs(across) < up * 0.2) return end.y >= 14 ? 'Go' : undefined
  if (up < -0.5) return turn.y <= 8 ? 'Hitch' : across > 0 ? 'Curl' : 'Comeback'
  if (Math.abs(up) < Math.abs(across) * 0.3) {
    if (across > 0) return end.y <= 7 ? 'Drag' : 'In'
    return end.y <= 3.5 ? 'Flat' : end.y <= 7 ? 'Quick out' : 'Out'
  }
  if (across > 0) return turn.y <= 5 && end.y <= 13 ? 'Slant' : turn.y >= 7 ? 'Post' : undefined
  return end.y <= 4 ? 'Flat' : turn.y >= 6 ? 'Corner' : undefined
}
