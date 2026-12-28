import type { DraftPlayer } from '../types/draft'
import type { Position } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { giveJob, isRushing, snapToField } from './draft'
import { pairUp } from './pairs'

// One tap that tells a whole defense who goes deep, who covers underneath, and who blitzes.

export type Coverage = { name: string; about: string; deep: number; under: 'man' | 'zone' }
export const COVERAGES: Coverage[] = [
  { name: 'Cover 0', about: 'All man, nobody deep', deep: 0, under: 'man' },
  { name: 'Cover 1', about: 'Man, one deep', deep: 1, under: 'man' },
  { name: '2-Man', about: 'Man, two deep', deep: 2, under: 'man' },
  { name: 'Cover 2', about: 'Zone, two deep', deep: 2, under: 'zone' },
  { name: 'Cover 3', about: 'Zone, three deep', deep: 3, under: 'zone' },
  { name: 'Cover 4', about: 'Zone, four deep', deep: 4, under: 'zone' },
]

const DEEP = 10
const DEEP_SPOT = 15
const UNDER_SPOT = 7
const FLAT_SPOT = 5

const isDefender = ({ side }: DraftPlayer) => side === 'defense'
const covering = (players: DraftPlayer[]) => players.filter((player) => isDefender(player) && !isRushing(player))
// Someone always has to be left underneath.
const fits = ({ deep }: Coverage, count: number) => count > deep

export const coveragesFor = (players: DraftPlayer[]): Coverage[] => COVERAGES.filter((call) => fits(call, covering(players).length))

// The coverage they're in now, if it's one of these.
export function coverageCalled(players: DraftPlayer[]): Coverage | undefined {
  const group = covering(players)
  const isDeep = ({ job, zone }: DraftPlayer) => job === 'zone' && zone !== undefined && zone.y >= DEEP
  const deep = group.filter(isDeep).length
  const under = group.filter((player) => !isDeep(player))
  return COVERAGES.find((call) => call.deep === deep && under.length > 0 && under.every(({ job }) => job === call.under))
}

const spread = (count: number, fieldWidth: number, y: (i: number) => number): Position[] =>
  Array.from({ length: count }, (_, i) => snapToField({ x: (fieldWidth * (i + 0.5)) / count, y: y(i) }, undefined, fieldWidth))

// Whoever is already deep and close to a spot takes it. The rest cover underneath, left
// to right. Anyone rushing keeps rushing.
export function runCoverage(players: DraftPlayer[], { deep, under }: Coverage, fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const group = covering(players)
  const spots = pairUp(spread(deep, fieldWidth, () => DEEP_SPOT), group, (spot, { start, group: position }) =>
    // Depth counts more than width, so the safeties go before the corners.
    Math.abs(spot.x - start.x) / 2 + Math.max(0, DEEP_SPOT - start.y) + (position === 'DB' ? 0 : 12),
  )
  const zones = new Map([...spots].map(([spot, player]) => [player.id, spot]))
  const rest = group.filter(({ id }) => !zones.has(id)).sort((a, b) => a.start.x - b.start.x)
  if (under === 'zone') {
    const isFlat = (i: number) => rest.length > 2 && (i === 0 || i === rest.length - 1)
    spread(rest.length, fieldWidth, (i) => (isFlat(i) ? FLAT_SPOT : UNDER_SPOT)).forEach((spot, i) => zones.set(rest[i].id, spot))
  }
  return players.map((player) => {
    if (!group.includes(player)) return player
    const still = { ...player, points: [], note: undefined }
    const zone = zones.get(player.id)
    return zone ? { ...still, job: 'zone', zone } : giveJob(still, 'man', fieldWidth)
  })
}

export type Pressure = { name: string; about: string; ids: string[] }

// Who can be sent, besides the line. Named for where they come from.
export function pressuresFor(players: DraftPlayer[], fieldWidth = FIELD_WIDTH): Pressure[] {
  const middle = fieldWidth / 2
  const off = ({ start }: DraftPlayer) => Math.abs(start.x - middle)
  const inside = (group: string) => players.filter((player) => isDefender(player) && player.group === group).sort((a, b) => off(a) - off(b))
  const [backers, backs] = [inside('LB'), inside('DB')]
  const corner = backs.at(-1)
  // The safety nearest the line comes from the least far away.
  const safety = [...backs.slice(0, -2)].sort((a, b) => a.start.y - b.start.y)[0]
  const send = (name: string, about: string, who: (DraftPlayer | undefined)[]) =>
    who.every((player) => player !== undefined) ? [{ name, about, ids: who.map(({ id }) => id) }] : []
  const all = [
    ...send('No blitz', 'Only the line rushes', []),
    ...send('Middle blitz', 'One linebacker up the middle', [backers[0]]),
    ...send('Double middle', 'Two linebackers inside', [backers[0], backers[1]]),
    ...send('Edge blitz', 'A linebacker off the edge', [backers.length > 1 ? backers.at(-1) : undefined]),
    ...send('Corner blitz', 'From out wide', [corner]),
    ...send('Safety blitz', 'A safety comes down', [safety]),
    ...send('Send them all', 'Every linebacker', backers.length > 2 ? backers : [undefined]),
  ]
  const total = players.filter(isDefender).length
  const line = players.filter((player) => isDefender(player) && player.group === 'DL' && isRushing(player)).length
  return total === 0 ? [] : all.filter(({ ids }) => total - line - ids.length >= 2)
}

const blitzers = (players: DraftPlayer[]) => players.filter((player) => isDefender(player) && player.group !== 'DL' && isRushing(player))

export const isSent = (players: DraftPlayer[], { ids }: Pressure): boolean => {
  const sent = blitzers(players)
  return sent.length === ids.length && sent.every(({ id }) => ids.includes(id))
}

// Sends them, and calls off anyone else's blitz. Everyone left keeps the same coverage,
// spread out again to fill the holes.
export function runPressure(players: DraftPlayer[], { ids }: Pressure, fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const before = coverageCalled(players)
  const isMan = covering(players).filter(({ job }) => job === 'man').length * 2 >= covering(players).length
  const calledOff = new Set(blitzers(players).map(({ id }) => id))
  const next = players.map((player): DraftPlayer => {
    if (ids.includes(player.id)) return { ...player, job: 'rush', points: [], note: undefined }
    return calledOff.has(player.id) ? { ...giveJob(player, isMan ? 'man' : 'zone', fieldWidth), points: [], note: undefined } : player
  })
  return before && fits(before, covering(next).length) ? runCoverage(next, before, fieldWidth) : next
}
