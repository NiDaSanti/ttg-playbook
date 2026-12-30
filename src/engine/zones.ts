import type { Play, Position } from '../types/play'
import { boxOf } from './areas'
import { FIELD_WIDTH } from './coords'

export type ZoneKind = 'flat' | 'short' | 'deep'

// The area one defender is responsible for, drawn as an oval. Sizes are in yards.
export type Zone = {
  playerId: string
  kind: ZoneKind
  name: string
  center: Position
  // Half the width and half the height.
  rx: number
  ry: number
  // Drawn by hand, so it isn't an oval.
  outline?: Position[]
}

const DEEP = 10
const FLAT_DEPTH = 5
// How far from the sideline the flat reaches, as a share of the field.
const FLAT_WIDTH = 0.25
const MIDDLE = 0.08
const SIZE = { deep: { most: 13.3, ry: 3.6 }, under: { most: 6.5, ry: 2.6 } }
const LEAST = 2.5

// How wide a deep zone must be, as a share of the field, to be called a half, third or quarter.
const DEEP_SHARES = [
  { count: 2, share: 0.4, name: 'Deep half' },
  { count: 3, share: 0.28, name: 'Deep third' },
  { count: 4, share: 0.2, name: 'Deep quarter' },
]

// Zones for everyone in zone coverage. Defenders at the same depth split the field, so
// each zone stops halfway to the next one.
export function zonesOf({ players, fieldWidth = FIELD_WIDTH }: Play): Zone[] {
  const spots = players.flatMap(({ id, side, covers, area, zoneName }) =>
    side === 'defense' && typeof covers === 'object' ? [{ id, center: covers, area, zoneName }] : [],
  )
  const isDeep = ({ y }: Position) => y >= DEEP
  // Its own name wins over the one worked out from where it is.
  const named = (zone: Zone, zoneName?: string): Zone => (zoneName ? { ...zone, name: zoneName } : zone)
  return spots.map(({ id, center, area, zoneName }) => {
    const deep = isDeep(center)
    if (area) {
      const { left, right, back, front } = boxOf(area)
      const middle = { x: (left + right) / 2, y: (back + front) / 2 }
      const isFlat = !deep && center.y <= FLAT_DEPTH && Math.min(center.x, fieldWidth - center.x) / fieldWidth < FLAT_WIDTH
      return named({ playerId: id, kind: deep ? 'deep' : isFlat ? 'flat' : 'short', name: 'My zone', center: middle, rx: (right - left) / 2, ry: (front - back) / 2, outline: area }, zoneName)
    }
    const row = spots.filter((other) => isDeep(other.center) === deep)
    const { most, ry } = deep ? SIZE.deep : SIZE.under
    const room = Math.min(
      most,
      center.x,
      fieldWidth - center.x,
      ...row
        .filter((other) => other.id !== id)
        .map((other) => Math.abs(other.center.x - center.x) / 2),
    )
    const rx = Math.max(LEAST, room)
    const isMiddle = Math.abs(center.x / fieldWidth - 0.5) < MIDDLE
    const zone = { playerId: id, center, rx, ry }
    if (deep) {
      const split = DEEP_SHARES.find(
        ({ count, share }) => count === row.length && (rx * 2) / fieldWidth >= share,
      )
      return named({ ...zone, kind: 'deep', name: split?.name ?? (isMiddle ? 'Deep middle' : 'Deep') }, zoneName)
    }
    const toSideline = Math.min(center.x, fieldWidth - center.x) / fieldWidth
    if (center.y <= FLAT_DEPTH && toSideline < FLAT_WIDTH) return named({ ...zone, kind: 'flat', name: 'Flat' }, zoneName)
    return named({ ...zone, kind: 'short', name: isMiddle ? 'Middle' : 'Short' }, zoneName)
  })
}
