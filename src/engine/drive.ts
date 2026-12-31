import type { League } from '../types/league'
import type { Side } from '../types/play'
import type { Down, Result } from '../types/result'
import { formatOf } from './league'
import { downName, nextDown } from './results'

// Where the ball is on the field, and where it goes next. Spots are in yards from the goal line
// behind the offense, whichever team that is.

export type GameField = { length: number; start: number; redZone: number; firstDown: number }
export type Placed = Down & { spot: number }
// `side` is ours: whether we have the ball.
export type Moment = { side: Side; now: Placed }

export function gameFieldOf(league: League): GameField {
  const { length, start } = formatOf(league)?.field ?? { length: 100, start: 25 }
  return { length, start, redZone: length >= 80 ? 20 : 10, firstDown: league.firstDown }
}

const otherSide = (side: Side): Side => (side === 'offense' ? 'defense' : 'offense')

// Nobody can need more than what's left to the goal line.
export function placeAt({ length, redZone }: GameField, spot: number, down: number, distance: number): Placed {
  const at = Math.min(length - 1, Math.max(1, Math.round(spot)))
  const left = length - at
  return { down, distance: Math.min(left, Math.max(1, Math.round(distance))), redZone: left <= redZone, spot: at }
}

export const kickoff = (field: GameField): Placed => placeAt(field, field.start, 1, field.firstDown)

export const isToGoal = ({ spot, distance }: Placed, { length }: GameField): boolean => distance >= length - spot

// The first down line stays where it is, until the ball gets to it. Then it's a new first down.
export function moveBall(now: Placed, spot: number, field: GameField): Placed {
  const line = now.spot + now.distance
  const { spot: at } = placeAt(field, spot, 1, 1)
  return at >= line ? placeAt(field, at, 1, field.firstDown) : placeAt(field, at, now.down, line - at)
}

// The other team's ball, right where it is.
export const switchSides = ({ side, now }: Moment, field: GameField): Moment => ({
  side: otherSide(side),
  now: placeAt(field, field.length - now.spot, 1, field.firstDown),
})

// What the next snap looks like. After a score the other team starts over, and after a turnover or
// a stop on 4th down they take it where it is.
export function afterPlay({ side, now }: Moment, { yards, ending }: Pick<Result, 'yards' | 'ending'>, field: GameField): Moment {
  if (ending === 'touchdown') return { side: otherSide(side), now: kickoff(field) }
  const ball = placeAt(field, now.spot + yards, 1, field.firstDown)
  if (ending === 'turnover' || (now.down === 4 && yards < now.distance)) return switchSides({ side, now: ball }, field)
  const { down, distance } = nextDown(now, { yards, ending }, field.firstDown)
  return { side, now: placeAt(field, ball.spot, down, distance) }
}

// "Our 25", from our side of things.
export function spotName(spot: number, side: Side, { length }: GameField): string {
  if (spot * 2 === length) return 'Midfield'
  const isBehind = spot * 2 < length
  return `${isBehind === (side === 'offense') ? 'Our' : 'Their'} ${isBehind ? spot : length - spot}`
}

export const callName = (now: Placed, field: GameField): string =>
  isToGoal(now, field) ? downName(now).replace(/\d+$/, 'Goal') : downName(now)
