import type { Draft, DraftPlayer } from '../types/draft'
import { canBeHot, type Play, type Side, type Takes } from '../types/play'
import { addLineUp, giveJob, isBlocking, movePlayer, playToDraft, speedOfRunner, takesOf } from './draft'
import { FIELD_WIDTH } from './coords'
import { SPEED, offenseWins, rushesByPath, type Outcome } from './matchup'
import { coverCost, describe, findMatches, pairUp } from './pairs'

// One on one matchups in the play creator.

type Field = Pick<Draft, 'teamSize' | 'fieldWidth'>
export type PairKind = 'cover' | 'block'
// Everyone who has the same opponent. More than one is a double team.
export type Pair = { kind: PairKind; target: DraftPlayer; by: DraftPlayer[] }

const across = (side: Side): Side => (side === 'offense' ? 'defense' : 'offense')

export const isRusher = ({ side, job, group, start, points }: DraftPlayer): boolean =>
  side === 'defense' &&
  (job ? job === 'rush' : rushesByPath({ group, path: points.length > 0 ? [start, ...points].map((at, time) => ({ ...at, time })) : [] }))

// Someone a defender could be told to cover.
const canCatch = ({ side, group }: DraftPlayer, teamSize: number) => side === 'offense' && canBeHot(group, teamSize)
const isReceiver = (player: DraftPlayer, teamSize: number) =>
  canCatch(player, teamSize) && player.group !== 'OL' && !isBlocking(player)

export function pairsOf(players: DraftPlayer[]): Pair[] {
  const pairs: Pair[] = []
  for (const player of players) {
    const target = players.find(({ id }) => id === takesOf(player)?.id)
    if (!target) continue
    const same = pairs.find((pair) => pair.target === target)
    if (same) same.by.push(player)
    else pairs.push({ kind: player.side === 'defense' ? 'cover' : 'block', target, by: [player] })
  }
  return pairs.sort((a, b) => a.target.start.x - b.target.start.x)
}

// Who nobody has. Receivers only count once someone is in man coverage, since a zone
// covers areas.
export function leftOver(players: DraftPlayer[], teamSize: number): { receivers: DraftPlayer[]; rushers: DraftPlayer[] } {
  const taken = new Set(pairsOf(players).map(({ target }) => target.id))
  const isMan = players.some(({ job }) => job === 'man')
  return {
    receivers: isMan ? players.filter((player) => isReceiver(player, teamSize) && !taken.has(player.id)) : [],
    rushers: players.some(isBlocking) ? players.filter((player) => isRusher(player) && !taken.has(player.id)) : [],
  }
}

function give(player: DraftPlayer, target: DraftPlayer, players: DraftPlayer[], fieldWidth: number): DraftPlayer {
  const takes = describe(target, players, fieldWidth)
  if (player.side === 'defense') return { ...giveJob(player, 'man', fieldWidth), takes }
  // Someone who was running a route stays in to block.
  return isBlocking(player) ? { ...player, takes } : { ...player, takes, pathType: 'block', points: [], carries: false, read: undefined }
}

export type Linked = { players: DraftPlayer[]; text: string }

// Matches two players from opposite sides. Whoever was picked first gets the job, unless
// it could only be the other one's. The same two again undoes it.
export function link(players: DraftPlayer[], firstId: string, secondId: string, { teamSize, fieldWidth }: Field): Linked | undefined {
  const first = players.find(({ id }) => id === firstId)
  const second = players.find(({ id }) => id === secondId)
  if (!first || !second || first.side === second.side) return undefined
  const [offense, defense] = first.side === 'offense' ? [first, second] : [second, first]
  if (offense.group === 'QB') return undefined
  const isBlock =
    !canCatch(offense, teamSize) ||
    (offense.group === 'OL' && isBlocking(offense)) ||
    (first === offense ? isBlocking(offense) || isRusher(defense) : isBlocking(offense) && isRusher(defense))
  const [player, target] = isBlock ? [offense, defense] : [defense, offense]
  const name = ({ label }: DraftPlayer) => label.trim() || '?'
  const isUndo = takesOf(player)?.id === target.id
  const next = isUndo ? { ...player, takes: undefined } : give(player, target, players, fieldWidth)
  return {
    players: players.map((other) => (other === player ? next : other)),
    text: isUndo ? `${name(player)} is free again.` : `${name(player)} ${isBlock ? 'blocks' : 'covers'} ${name(target)}.`,
  }
}

// A cover this deep is there to stop long passes, so it's left alone.
const DEEP = 10

// Fills in everyone who has nobody: a defender for each receiver, and a blocker for each
// rusher. Matchups the coach already picked stay.
export function matchEveryone(players: DraftPlayer[], { teamSize, fieldWidth }: Field): DraftPlayer[] {
  const taken = new Set(pairsOf(players).map(({ target }) => target.id))
  const chosen = new Map<string, DraftPlayer>()
  const fill = (by: DraftPlayer[], targets: DraftPlayer[], cost: (a: DraftPlayer, b: DraftPlayer) => number) => {
    const free = by.filter((player) => !chosen.has(player.id))
    for (const [player, target] of pairUp(free, targets.filter(({ id }) => !taken.has(id)), cost)) {
      chosen.set(player.id, target)
      taken.add(target.id)
    }
  }
  const receivers = players.filter((player) => isReceiver(player, teamSize))
  const free = players.filter((player) => player.side === 'defense' && !takesOf(player) && !isRusher(player))
  fill(free.filter(({ job }) => job === 'man'), receivers, coverCost)
  // Whoever is left gets someone from a short zone.
  fill(free.filter(({ job, zone, start }) => job !== 'man' && (zone ?? start).y < DEEP), receivers, coverCost)
  fill(
    players.filter((player) => player.side === 'offense' && isBlocking(player) && !takesOf(player)),
    players.filter(isRusher),
    (blocker, rusher) => Math.abs(blocker.start.x - rusher.start.x),
  )
  return players.map((player) => {
    const target = chosen.get(player.id)
    return target ? give(player, target, players, fieldWidth) : player
  })
}

// Deals the same receivers out to the same defenders in another order.
export function shuffleCoverage(players: DraftPlayer[], field: Field, random: () => number = Math.random): DraftPlayer[] {
  const covering = players.filter((player) => player.side === 'defense' && takesOf(player)?.id)
  if (covering.length < 2) return players
  const mixed = covering.map((player) => ({ player, at: random() })).sort((a, b) => a.at - b.at).map(({ player }) => player)
  // Each takes the next one's receiver, so nobody keeps the same one.
  const next = new Map(mixed.map((player, i) => [player.id, mixed[(i + 1) % mixed.length].takes]))
  return lineUpAcross(players.map((player) => (next.has(player.id) ? { ...player, takes: next.get(player.id) } : player)), field)
}

export const clearMatches = (players: DraftPlayer[]): DraftPlayer[] =>
  players.map((player) => (player.takes ? { ...player, takes: undefined } : player))

// How far to the side a defender can be and still be across from a receiver, and the
// room between two defenders, in yards.
const ASIDE = 3.5
const ROOM = 2
const isAside = (defender: DraftPlayer, target: DraftPlayer) =>
  target.group !== 'RB' && Math.abs(defender.start.x - target.start.x) > ASIDE

const coverPairs = (players: DraftPlayer[]) =>
  pairsOf(players).flatMap(({ kind, target, by }) => (kind === 'cover' ? by.map((defender) => ({ defender, target })) : []))

export const isOutOfPlace = (players: DraftPlayer[]): boolean => coverPairs(players).some(({ defender, target }) => isAside(defender, target))

// Puts each defender in front of the receiver they cover, at the same depth.
export function lineUpAcross(players: DraftPlayer[], { fieldWidth }: Pick<Field, 'fieldWidth'>): DraftPlayer[] {
  const moving = coverPairs(players).filter(({ defender, target }) => isAside(defender, target))
  let next = players
  const settled = new Set(players.filter(({ side, id }) => side === 'defense' && !moving.some(({ defender }) => defender.id === id)).map(({ id }) => id))
  for (const { defender, target } of moving) {
    const inside = target.start.x < fieldWidth / 2 ? 1 : -1
    let x = Math.round(target.start.x * 2) / 2
    const isTaken = () => next.some(({ id, start }) => settled.has(id) && Math.hypot(start.x - x, start.y - defender.start.y) < ROOM)
    for (let i = 0; i < 8 && isTaken(); i++) x += inside * 1.5
    next = next.map((player) => (player.id === defender.id ? movePlayer(player, { x, y: player.start.y }, fieldWidth) : player))
    settled.add(defender.id)
  }
  return next
}

// Finds matchups again after someone new lines up on the other side.
export function relink(players: DraftPlayer[], fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const lost = players.filter(({ takes }) => takes && !players.some(({ id }) => id === takes.id))
  if (lost.length === 0) return players
  const found = new Map(
    (['offense', 'defense'] as const).flatMap((side) => [
      ...findMatches(
        lost.filter((player) => player.side === side),
        players.filter((player) => player.side === across(side) && player.group !== 'QB'),
        fieldWidth,
      ),
    ]),
  )
  return players.map((player) => {
    const target = found.get(player)
    return target ? { ...player, takes: describe(target, players, fieldWidth) } : player
  })
}

// Forgets exactly who, but not what they were like, so `relink` can look for them again.
export const unlink = (players: DraftPlayer[]): DraftPlayer[] =>
  players.map((player) => (player.takes ? { ...player, takes: { ...player.takes, id: undefined } satisfies Takes } : player))

// Brings in another play's players on the other side, with everything they do.
export function bringIn(players: DraftPlayer[], opponent: Play, fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const theirs = playToDraft(opponent, 'opponent').players
  const side = theirs[0]?.side
  return relink(addLineUp(unlink(players.filter((player) => player.side !== side)), theirs), fieldWidth)
}

export type Edge = { side?: Side; text: string }

// Who has the better of it, before anyone moves. Coverage uses the speeds they'll run at.
export function edgeOf({ kind, target, by }: Pair): Edge {
  const [player] = by
  if (kind === 'block') {
    if (by.length > 1) return { side: 'offense', text: 'Double team' }
    const isBig = player.group === 'OL' || player.group === 'TE'
    if (target.group === 'DL') return isBig ? { text: 'Even fight' } : { side: 'defense', text: 'Giving up size' }
    return isBig ? { side: 'offense', text: 'Size advantage' } : { text: 'Even fight' }
  }
  if (by.length > 1) return { side: 'defense', text: 'Double covered' }
  if (isBlocking(target)) return { text: 'Staying in to block' }
  if (target.points.length === 0) return { text: 'No route yet' }
  const speed = SPEED[player.group === 'DL' || player.group === 'LB' ? player.group : 'DB']
  const ahead = speedOfRunner(target) - speed
  if (ahead > 1.2) return { side: 'offense', text: 'Big mismatch' }
  if (ahead > 0.3) return { side: 'offense', text: `${target.label} is faster` }
  if (ahead < -0.3) return { side: 'defense', text: `${player.label} is faster` }
  return { text: 'Even race' }
}

// Who won, in a word or two.
export function verdictOf(outcome: Outcome): { winner: Side; title: string } {
  const winner = offenseWins(outcome) ? 'offense' : 'defense'
  const title =
    outcome.type === 'sack' ? 'Sacked!'
    : outcome.type === 'open' ? (outcome.yards >= 15 ? 'Big play!' : outcome.space > 5 ? 'Wide open!' : 'Open!')
    : outcome.type === 'run' ? (!outcome.tackled || outcome.yards >= 10 ? 'Breakaway!' : outcome.yards >= 4 ? 'Good run' : 'Stuffed!')
    : 'Lockdown!'
  return { winner, title }
}
