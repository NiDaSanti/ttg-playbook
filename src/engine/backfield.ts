import type { DraftPlayer } from '../types/draft'
import { FIELD_WIDTH } from './coords'
import { crossOver, movePlayer, snapToField } from './draft'
import { quarterbackOf } from './moves'

// Changes to a formation that leave the rest of it alone: how far back the quarterback stands,
// and a wing just off the end of the line.

export type Depth = 'under' | 'pistol' | 'gun'
export const DEPTHS: { depth: Depth; name: string; about: string }[] = [
  { depth: 'under', name: 'Under center', about: 'Right behind the center' },
  { depth: 'pistol', name: 'Pistol', about: 'Short, with a back behind' },
  { depth: 'gun', name: 'Shotgun', about: 'Back, with a back beside' },
]

const isOffense = ({ side }: DraftPlayer) => side === 'offense'
// Backs from the deepest one. A back out wide or on the wing isn't in the backfield.
const inBackfield = (players: DraftPlayer[], x: number) =>
  players.filter((player) => isOffense(player) && player.group === 'RB' && Math.abs(player.start.x - x) < 5).sort((a, b) => a.start.y - b.start.y)

export function depthOf(players: DraftPlayer[]): Depth | undefined {
  const quarterback = quarterbackOf(players)
  if (!quarterback) return undefined
  const { x, y } = quarterback.start
  if (y > -3.4) return 'under'
  return inBackfield(players, x).some(({ start }) => Math.abs(start.x - x) < 1 && start.y < y - 1) ? 'pistol' : 'gun'
}

// Where the quarterback stands, and then each back, as yards from the ball.
const SPOTS: Record<Depth, { quarterback: number; backs: [x: number, y: number][] }> = {
  under: { quarterback: -2.5, backs: [[0, -7.5], [0, -5], [-3.5, -6]] },
  pistol: { quarterback: -4.5, backs: [[0, -7.5], [2.8, -5], [-2.8, -5]] },
  gun: { quarterback: -5, backs: [[-2.5, -5], [2.5, -5], [-4.3, -6.5]] },
}

export function setDepth(players: DraftPlayer[], depth: Depth, fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const quarterback = quarterbackOf(players)
  if (!quarterback) return players
  const { x } = quarterback.start
  const { quarterback: y, backs } = SPOTS[depth]
  const spots = new Map(inBackfield(players, x).slice(0, backs.length).map((player, i) => [player.id, { x: x + backs[i][0], y: backs[i][1] }]))
  spots.set(quarterback.id, { x, y })
  return players.map((player) => {
    const spot = spots.get(player.id)
    return spot ? movePlayer(player, snapToField(spot, undefined, fieldWidth), fieldWidth) : player
  })
}

export type End = 'left' | 'right'
const WING = { out: 1.6, y: -2.5 }
// Two on the same team need this much room.
const SPACE = 1.5

// The last man on the line on that side.
function endOf(players: DraftPlayer[], end: End): number | undefined {
  const line = players.filter(({ side, group, start }) => side === 'offense' && start.y > -1.6 && (group === 'OL' || group === 'TE'))
  const tight = line.filter(({ group }) => group === 'OL')
  if (tight.length === 0) return undefined
  const [left, right] = [Math.min(...tight.map(({ start }) => start.x)), Math.max(...tight.map(({ start }) => start.x))]
  // A tight end counts when he's next to a tackle, not out wide.
  const near = line.filter(({ start }) => start.x > left - 3 && start.x < right + 3).map(({ start }) => start.x)
  return end === 'left' ? Math.min(...near) : Math.max(...near)
}

export function wingOn(players: DraftPlayer[], end: End): DraftPlayer | undefined {
  const x = endOf(players, end)
  if (x === undefined) return undefined
  const way = end === 'left' ? -1 : 1
  return players.find(({ side, group, start }) => {
    const out = (start.x - x) * way
    return side === 'offense' && group !== 'OL' && group !== 'QB' && out >= 1 && out <= 2.6 && start.y <= -1.6 && start.y >= -3.6
  })
}

// Moves someone to the wing. An extra back or tight end goes first, then the closest receiver.
// Tapped again, he goes back out to the slot.
export function toggleWing(players: DraftPlayer[], end: End, fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const x = endOf(players, end)
  if (x === undefined) return players
  const way = end === 'left' ? -1 : 1
  const move = (player: DraftPlayer, to: { x: number; y: number }) =>
    players.map((other) => (other === player ? { ...crossOver({ ...player, motion: undefined }, snapToField(to, undefined, fieldWidth), fieldWidth), motion: undefined } : other))
  const wing = wingOn(players, end)
  if (wing) {
    let to = { x: x + way * 6, y: -2 }
    for (let i = 0; i < 6 && players.some((other) => other !== wing && isOffense(other) && Math.hypot(other.start.x - to.x, other.start.y - to.y) < SPACE); i++) to = { ...to, x: to.x + way * 1.5 }
    return move(wing, to)
  }
  const spot = { x: x + way * WING.out, y: WING.y }
  const other = wingOn(players, end === 'left' ? 'right' : 'left')
  const backs = players.filter((player) => isOffense(player) && player.group === 'RB').length
  const [who] = players
    .filter((player) => isOffense(player) && player !== other && (player.group === 'WR' || player.group === 'TE' || (player.group === 'RB' && backs > 1)))
    // Not the one the wing lines up next to.
    .filter((player) => !(player.group === 'TE' && Math.abs(player.start.x - x) < 0.1))
    .sort((a, b) => costOf(a, spot) - costOf(b, spot))
  if (!who) return players
  return move(who, spot)
}

const costOf = ({ start, group }: DraftPlayer, spot: { x: number; y: number }) =>
  Math.hypot(start.x - spot.x, start.y - spot.y) + (group === 'WR' ? 3 : 0) + (start.y > -1.5 ? 1 : 0)
