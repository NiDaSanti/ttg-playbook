import type { DraftPlayer } from '../types/draft'
import type { Position } from '../types/play'
import { clamp } from './blend'
import { FIELD_WIDTH } from './coords'
import type { Zone } from './zones'

// Zones a coach draws by hand: any outline, not just an oval.

const round = (value: number) => Math.round(value * 100) / 100
const FRONT = 39
// Smaller than this across, in yards, is a slip of the finger.
const LEAST = 2.5
// Corners kept from a traced outline.
const CORNERS = 18

export function boxOf(area: Position[]): { left: number; right: number; back: number; front: number } {
  const [xs, ys] = [area.map(({ x }) => x), area.map(({ y }) => y)]
  return { left: Math.min(...xs), right: Math.max(...xs), back: Math.min(...ys), front: Math.max(...ys) }
}

export const middleOf = (area: Position[]): Position => {
  const { left, right, back, front } = boxOf(area)
  const middle = { x: round((left + right) / 2), y: round(Math.max(1, (back + front) / 2)) }
  if (isInside(area, middle)) return middle
  // A bent shape can miss its own middle, so it's the average of the edge pulled to the nearest corner.
  return [...area].sort((a, b) => Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y))[0]
}

export function isInside(area: Position[], { x, y }: Position): boolean {
  let inside = false
  area.forEach((a, i) => {
    const b = area[(i + area.length - 1) % area.length]
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  })
  return inside
}

// The closest spot to this one that's still in the zone.
export function holdInside(area: Position[], at: Position): Position {
  if (isInside(area, at)) return at
  let best = { spot: area[0], away: Infinity }
  area.forEach((a, i) => {
    const b = area[(i + 1) % area.length]
    const long = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
    const share = long === 0 ? 0 : clamp(((at.x - a.x) * (b.x - a.x) + (at.y - a.y) * (b.y - a.y)) / long)
    const spot = { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share }
    const away = Math.hypot(at.x - spot.x, at.y - spot.y)
    if (away < best.away) best = { spot, away }
  })
  return best.spot
}

const keepOn = (fieldWidth: number) => ({ x, y }: Position): Position => ({ x: round(clamp(x, 0, fieldWidth)), y: round(clamp(y, 0, FRONT)) })

// An outline from a finger's path, with corners spread evenly around it. Nothing when it's too
// small to be meant.
export function areaFrom(line: Position[], fieldWidth = FIELD_WIDTH): Position[] | undefined {
  if (line.length < 3) return undefined
  const { left, right, back, front } = boxOf(line)
  if (right - left < LEAST || front - back < LEAST) return undefined
  const loop = [...line, line[0]]
  const lengths = loop.slice(1).map((at, i) => Math.hypot(at.x - loop[i].x, at.y - loop[i].y))
  const total = lengths.reduce((sum, length) => sum + length, 0)
  const corners: Position[] = []
  let [leg, before] = [0, 0]
  for (let i = 0; i < CORNERS; i++) {
    const want = (total * i) / CORNERS
    while (leg < lengths.length - 1 && before + lengths[leg] < want) before += lengths[leg++]
    const share = lengths[leg] === 0 ? 0 : (want - before) / lengths[leg]
    corners.push({ x: loop[leg].x + (loop[leg + 1].x - loop[leg].x) * share, y: loop[leg].y + (loop[leg + 1].y - loop[leg].y) * share })
  }
  const area = corners.map(keepOn(fieldWidth))
  const box = boxOf(area)
  return box.front - box.back < 1 ? undefined : area
}

// A zone nobody has reshaped yet, as an outline.
export const outlineOf = ({ center, rx, ry, outline }: Pick<Zone, 'center' | 'rx' | 'ry' | 'outline'>): Position[] =>
  outline ?? Array.from({ length: CORNERS }, (_, i) => {
    const turn = (i / CORNERS) * Math.PI * 2
    return { x: center.x + Math.cos(turn) * rx, y: center.y + Math.sin(turn) * ry }
  })

export const giveArea = (player: DraftPlayer, area: Position[]): DraftPlayer => ({ ...player, job: 'zone', points: [], area, zone: middleOf(area) })

// Bigger or smaller, from the middle out. Each way can change on its own.
export function resize(player: DraftPlayer, zone: Zone, wide: number, tall: number, fieldWidth = FIELD_WIDTH): DraftPlayer {
  const { center } = zone
  const area = outlineOf(zone).map(({ x, y }) => keepOn(fieldWidth)({ x: center.x + (x - center.x) * wide, y: center.y + (y - center.y) * tall }))
  const { left, right, back, front } = boxOf(area)
  return right - left < LEAST || front - back < LEAST ? player : { ...giveArea(player, area), zoneName: player.zoneName }
}
