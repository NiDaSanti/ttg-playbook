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
  // After a safety they kick it away too.
  if (ending === 'touchdown' || ending === 'safety') return { side: otherSide(side), now: kickoff(field) }
  const ball = placeAt(field, now.spot + yards, 1, field.firstDown)
  if (ending === 'turnover' || (now.down === 4 && yards < now.distance)) return switchSides({ side, now: ball }, field)
  const { down, distance } = nextDown(now, { yards, ending }, field.firstDown)
  return { side, now: placeAt(field, ball.spot, down, distance) }
}

// Where a team starts when a kick goes into the end zone.
const touchback = ({ length, start }: GameField) => (length >= 80 ? 20 : start)

// `end` is where the other team got it, from the kicking team's side. In the end zone, it comes out.
export function afterPunt({ side }: Moment, end: number, field: GameField): Moment {
  const spot = end >= field.length ? touchback(field) : field.length - end
  return { side: otherSide(side), now: placeAt(field, spot, 1, field.firstDown) }
}

// The other team starts over, after a score or when the ball is given up.
export const startOver = ({ side }: Moment, field: GameField): Moment => ({ side: otherSide(side), now: kickoff(field) })

// A miss from close doesn't pin them at their own goal. `back` is how far behind the line it was
// kicked from, where that counts.
export function afterMiss({ side, now }: Moment, back: number, field: GameField): Moment {
  return { side: otherSide(side), now: placeAt(field, Math.max(touchback(field), field.length - now.spot + back), 1, field.firstDown) }
}

// The snap to the goal posts: the end zone, and the holder behind the line.
export const kickLength = ({ spot }: Placed, { length }: GameField): number => length - spot + 17

export type Penalty = { onOffense: boolean; yards: number; firstDown: boolean; losesDown: boolean }

// Marked from where the play started. It never moves more than half the way to the goal line.
export function afterPenalty({ side, now }: Moment, { onOffense, yards, firstDown, losesDown }: Penalty, field: GameField): Moment & { moved: number } {
  const moved = Math.min(yards, Math.floor((onOffense ? now.spot : field.length - now.spot) / 2))
  const placed = moveBall(now, now.spot + (onOffense ? -moved : moved), field)
  if (!onOffense) return { side, moved, now: firstDown ? placeAt(field, placed.spot, 1, field.firstDown) : placed }
  if (!losesDown) return { side, moved, now: placed }
  return now.down === 4 ? { ...switchSides({ side, now: placed }, field), moved } : { side, moved, now: { ...placed, down: now.down + 1 } }
}

// "Our 25", from our side of things.
export function spotName(spot: number, side: Side, { length }: GameField): string {
  if (spot * 2 === length) return 'Midfield'
  const isBehind = spot * 2 < length
  return `${isBehind === (side === 'offense') ? 'Our' : 'Their'} ${isBehind ? spot : length - spot}`
}

export const callName = (now: Placed, field: GameField): string =>
  isToGoal(now, field) ? downName(now).replace(/\d+$/, 'Goal') : downName(now)
