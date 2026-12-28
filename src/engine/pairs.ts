import type { Group, Player, Takes } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { positionName } from './jobs'

// Who a player is matched up with, one on one: the receiver a defender covers, or the
// defender someone blocks.

type Spot = Pick<Player, 'id' | 'label' | 'group' | 'side' | 'start'>

// Pairs people up so the total distance is smallest, and nobody goes too far.
export function pairUp<A, B>(from: A[], to: B[], cost: (a: A, b: B) => number): Map<A, B> {
  let best = { pairs: new Map<A, B>(), cost: Infinity }
  const NOBODY = 100
  function choose(i: number, used: Set<B>, pairs: [A, B][], total: number) {
    if (total >= best.cost) return
    if (i === from.length) {
      best = { pairs: new Map(pairs), cost: total }
      return
    }
    const options = to
      .filter((b) => !used.has(b))
      .map((b) => ({ b, c: cost(from[i], b) }))
      .filter(({ c }) => c < NOBODY)
      .sort((a, b) => a.c - b.c)
      .slice(0, 5)
    for (const { b, c } of options) choose(i + 1, new Set(used).add(b), [...pairs, [from[i], b]], total + c)
    choose(i + 1, used, pairs, total + NOBODY)
  }
  choose(0, new Set(), [], 0)
  return best.pairs
}

// How far a defender is from a receiver. Corners take the widest receivers, and
// linebackers the backs.
export const coverCost = (defender: Pick<Spot, 'group' | 'start'>, receiver: Pick<Spot, 'group' | 'start'>): number =>
  Math.abs(defender.start.x - receiver.start.x) +
  (receiver.group === 'RB' && defender.group === 'DB' ? 4 : 0) +
  (receiver.group === 'WR' && defender.group === 'LB' ? 2 : 0)

// Someone, described well enough to find on another team that lines up differently.
export function describe(target: Spot, everyone: Spot[], fieldWidth = FIELD_WIDTH): Takes {
  const teammates = everyone.filter(({ side }) => side === target.side)
  return {
    id: target.id,
    label: target.label.trim() || '?',
    group: target.group,
    across: Math.min(1, Math.max(0, target.start.x / fieldWidth)),
    name: positionName(target, teammates),
  }
}

// How unlike the description someone is. The letter and the position matter most, then
// where they stand. Infinity when neither fits.
const DIFFERENT = 25
function unlike({ label, group, across }: Takes, other: { label: string; group: Group; start: { x: number } }, fieldWidth: number): number {
  const isLabel = other.label === label
  const isGroup = other.group === group
  if (!isLabel && !isGroup) return Infinity
  return Math.abs(other.start.x / fieldWidth - across) * 20 + (isLabel ? 0 : DIFFERENT) + (isGroup ? 0 : DIFFERENT / 2)
}

// Finds everyone's matchup among these opponents. Two players told to take different
// people never end up with the same one, but two told to take the same one do.
export function findMatches<P extends { takes?: Takes }, T extends { label: string; group: Group; start: { x: number } }>(
  players: P[],
  opponents: T[],
  fieldWidth = FIELD_WIDTH,
): Map<P, T> {
  const keyOf = ({ label, group, across }: Takes) => `${label} ${group} ${across}`
  const options = players
    .flatMap((player) => {
      const { takes } = player
      return takes ? opponents.map((target) => ({ player, target, key: keyOf(takes), cost: unlike(takes, target, fieldWidth) })) : []
    })
    .filter(({ cost }) => cost < Infinity)
    .sort((a, b) => a.cost - b.cost)
  const found = new Map<P, T>()
  const claimed = new Map<T, string>()
  const chosen = new Map<string, T>()
  for (const { player, target, key } of options) {
    if (found.has(player) || (claimed.get(target) ?? key) !== key || (chosen.get(key) ?? target) !== target) continue
    found.set(player, target)
    claimed.set(target, key)
    chosen.set(key, target)
  }
  return found
}
