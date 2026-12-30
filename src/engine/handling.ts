import type { Play, Player, Position } from '../types/play'
import { positionAt } from './motion'

// Who has the ball behind the line, and when it changes hands.

// `arrives` is later than `time` when it's in the air.
export type Exchange = { from: Player; to: Player; how: 'hand' | 'pitch' | 'fake'; time: number; arrives: number }

const STEP = 0.05
// Yards per second.
const PITCH_SPEED = 14
// Farther apart than this, a handoff has to be tossed.
const ARMS = 2.4
// How long a holder needs before he can give it up again, and how long he looks for the chance.
const SETTLE = 0.2
// It takes this long to get back to the quarterback.
const SNAP = 0.3
const WINDOW = 2
// About how far a good pitch goes.
const PITCH = 3.5

const gap = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y)

// When the runner gets the ball: when he and the quarterback are closest.
export function handoffTime(carrier: Player, quarterback: Player | undefined): number {
  if (!quarterback) return 0
  return closest(quarterback, carrier, 0, 1.5)
}

function closest(from: Player, to: Player, start: number, end: number): number {
  let best = { time: start, d: Infinity }
  for (let time = start; time <= end; time += STEP) {
    const d = gap(positionAt(to, time), positionAt(from, time))
    if (d < best.d - 0.01) best = { time, d }
  }
  return best.time
}

// Soon, not too far, and never forward.
function pitchTime(from: Player, to: Player, start: number): number {
  let best = { time: start, cost: Infinity }
  for (let time = start; time <= start + WINDOW; time += STEP) {
    const [a, b] = [positionAt(from, time), positionAt(to, time)]
    const cost = Math.abs(gap(a, b) - PITCH) + (time - start) * 0.8 + (b.y > a.y + 0.3 ? 6 : 0) + (a.y > 0 ? 6 : 0)
    if (cost < best.cost - 0.01) best = { time, cost }
  }
  return best.time
}

// Every time the ball changes hands, or looks like it does.
export function exchangesOf({ moves = [] }: Play, offense: Player[]): Exchange[] {
  let holder = offense.find(({ group }) => group === 'QB')
  const list: Exchange[] = []
  for (const { to: id, how } of moves) {
    const to = offense.find((player) => player.id === id)
    if (!holder || !to || to === holder) continue
    const last = list.at(-1)
    const start = last ? last.arrives + SETTLE : SNAP
    const time = how === 'pitch' ? pitchTime(holder, to, start) : closest(holder, to, start, last ? start + WINDOW : 1.5)
    const away = gap(positionAt(holder, time), positionAt(to, time))
    const isTossed = how === 'pitch' || (how === 'hand' && away > ARMS)
    list.push({ from: holder, to, how: isTossed ? 'pitch' : how, time, arrives: time + (isTossed ? away / PITCH_SPEED : 0) })
    if (how !== 'fake') holder = to
  }
  return list
}

// Who has it now. While it's in the air, it's whoever it's going to.
export const holderAt = (exchanges: Exchange[], first: Player | undefined, time: number): Player | undefined =>
  exchanges.findLast((one) => one.how !== 'fake' && time >= one.time)?.to ?? first
