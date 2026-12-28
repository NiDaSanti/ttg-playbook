import type { DraftPlayer } from '../types/draft'
import type { Position, Side } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { snapToField } from './draft'

// One tap that gives the whole line its job.
type Step = [x: number, y: number]
export type LineCall = { name: string; about: string; side: Side; steps: (place: Place) => Step[] }

// Where a lineman is: his number from the left, how many there are, and which side of the ball.
type Place = { index: number; count: number; side: -1 | 0 | 1 }

const zone = (to: -1 | 1): LineCall['steps'] => () => [[to * 2, 1.5]]
const slide = (to: -1 | 1): LineCall['steps'] => () => [[to * 1.5, -0.5]]
// The backside guard pulls, and everyone else blocks away from the hole.
const power = (to: -1 | 1): LineCall['steps'] => ({ index, count, side }) => {
  const isPuller = side === -to && index === (count - 1) / 2 - to
  return isPuller ? [[to, -1.5], [to * 7, -1.5], [to * 8, 3]] : side === -to ? [[0, 2]] : [[-to * 1.5, 1.5]]
}
const slant = (to: -1 | 1): LineCall['steps'] => () => [[to * 1.5, -1.5], [to * 1.5, -3.5]]

export const LINE_CALLS: LineCall[] = [
  { name: 'Pass protect', about: 'Form a pocket', side: 'offense', steps: () => [] },
  { name: 'Slide left', about: 'Protect to the left', side: 'offense', steps: slide(-1) },
  { name: 'Slide right', about: 'Protect to the right', side: 'offense', steps: slide(1) },
  { name: 'Drive', about: 'Straight ahead', side: 'offense', steps: () => [[0, 2]] },
  { name: 'Zone left', about: 'Step left together', side: 'offense', steps: zone(-1) },
  { name: 'Zone right', about: 'Step right together', side: 'offense', steps: zone(1) },
  { name: 'Power left', about: 'A guard pulls left', side: 'offense', steps: power(-1) },
  { name: 'Power right', about: 'A guard pulls right', side: 'offense', steps: power(1) },
  { name: 'Straight rush', about: 'Each to his gap', side: 'defense', steps: () => [] },
  { name: 'Slant left', about: 'One gap to the left', side: 'defense', steps: slant(-1) },
  { name: 'Slant right', about: 'One gap to the right', side: 'defense', steps: slant(1) },
  { name: 'Pinch', about: 'Clog the middle', side: 'defense', steps: ({ side }) => [[-side * 1.5, -1.5], [-side * 2, -3.5]] },
  { name: 'Contain', about: 'Keep him inside', side: 'defense', steps: ({ index, count, side }) => (index === 0 || index === count - 1 ? [[side * 2, -1.5], [side * 2, -4]] : []) },
  { name: 'Twist', about: 'Two trade places', side: 'defense', steps: ({ index, count }) => {
    const first = Math.floor(count / 2) - 1
    return index === first ? [[1.5, -1], [3.5, -3]] : index === first + 1 ? [[-1, 0.5], [-3.5, -1.5], [-3.5, -3.5]] : []
  } },
]

const isLine = (player: DraftPlayer, side: Side) => player.group === (side === 'offense' ? 'OL' : 'DL')

// The calls this line has enough people for.
export function lineCallsFor(players: DraftPlayer[], side: Side): LineCall[] {
  const count = players.filter((player) => isLine(player, side)).length
  return count < 2 ? [] : LINE_CALLS.filter((call) => call.side === side && (!call.name.startsWith('Power') || count % 2 === 1))
}

export function runLineCall(players: DraftPlayer[], { side, steps }: LineCall, fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const line = players.filter((player) => isLine(player, side)).sort((a, b) => a.start.x - b.start.x)
  const middle = line.reduce((sum, { start }) => sum + start.x, 0) / line.length
  return players.map((player) => {
    const index = line.indexOf(player)
    if (index === -1) return player
    const { x, y } = player.start
    const place = Math.abs(x - middle) < 0.6 ? 0 : x < middle ? -1 : 1
    const points = steps({ index, count: line.length, side: place }).map(([dx, dy]): Position =>
      snapToField({ x: x + dx, y: y + dy }, undefined, fieldWidth),
    )
    return { ...player, points, note: undefined, ...(side === 'offense' ? { pathType: 'block' as const } : { job: 'rush' as const }) }
  })
}
