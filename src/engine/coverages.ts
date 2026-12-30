import type { DraftPlayer } from '../types/draft'
import type { Position } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { giveJob, isRushing, snapToField } from './draft'
import { pairUp } from './pairs'

// One tap that tells a whole defense who goes deep, who covers underneath, and who blitzes.

export type Coverage = {
  name: string
  about: string
  // How many are behind everyone, and what the rest do.
  deep: number
  under: 'man' | 'zone'
  // Where the deep ones go, as a share of the field from left to right. Left out, they split it evenly.
  back?: { across: number; y: number; name?: string }[]
  // Zone defenders underneath who help while the rest play man.
  help?: { across: number; y: number; name: string }[]
  // Who stays underneath when there's a choice: the safeties, or the corner on the left.
  stays?: 'safeties' | 'left corner'
  // A safety comes down to the middle, and linebackers take the flats.
  isBuzz?: boolean
  // Another way to play one of the others.
  isTwist?: boolean
}

export const COVERAGES: Coverage[] = [
  { name: 'Cover 0', about: 'All man, nobody deep', deep: 0, under: 'man' },
  { name: 'Cover 1', about: 'Man, one deep', deep: 1, under: 'man' },
  { name: '2-Man', about: 'Man, two deep', deep: 2, under: 'man' },
  { name: 'Cover 2', about: 'Zone, two deep', deep: 2, under: 'zone' },
  { name: 'Cover 3', about: 'Zone, three deep', deep: 3, under: 'zone' },
  { name: 'Cover 4', about: 'Zone, four deep', deep: 4, under: 'zone' },
  { name: 'Cover 6', about: 'Quarters left, half right', deep: 3, under: 'zone', back: [{ across: 0.125, y: 15, name: 'Deep quarter' }, { across: 0.375, y: 15, name: 'Deep quarter' }, { across: 0.75, y: 15, name: 'Deep half' }] },
  { name: 'Tampa 2', about: 'Cover 2, and one runs the middle', deep: 3, under: 'zone', back: [{ across: 0.22, y: 16 }, { across: 0.5, y: 12, name: 'Deep hole' }, { across: 0.78, y: 16 }] },
  { name: 'Cover 1 Robber', about: 'Man, and one waits in the middle', deep: 1, under: 'man', help: [{ across: 0.5, y: 8, name: 'Robber' }], isTwist: true },
  { name: 'Cover 2 Invert', about: 'Corners deep, safeties short', deep: 2, under: 'zone', stays: 'safeties', isTwist: true },
  { name: 'Cover 3 Cloud', about: 'The left corner takes the flat', deep: 3, under: 'zone', stays: 'left corner', isTwist: true },
  { name: 'Cover 3 Buzz', about: 'A safety drops into the middle', deep: 3, under: 'zone', isBuzz: true, isTwist: true },
  { name: 'Prevent', about: 'Four very deep, stop the long one', deep: 4, under: 'zone', back: [0.125, 0.375, 0.625, 0.875].map((across) => ({ across, y: 21, name: 'Very deep' })) },
]

const DEEP = 10
const DEEP_SPOT = 15
const UNDER_SPOT = 7
const FLAT_SPOT = 5

const isDefender = ({ side }: DraftPlayer) => side === 'defense'
const covering = (players: DraftPlayer[]) => players.filter((player) => isDefender(player) && !isRushing(player))
// Someone always has to be left underneath.
const fits = ({ deep, help = [] }: Coverage, count: number) => count > deep + help.length

// Everyone's job and spot, to tell whether two calls come out the same.
const jobsIn = (players: DraftPlayer[]) => JSON.stringify(covering(players).map(({ id, job, zone, area }) => [id, job, job === 'zone' && zone, job === 'zone' && area]))

// The ones this defense has the people for. On a small team, two can come out the same, so only
// the first is listed.
export function coveragesFor(players: DraftPlayer[], fieldWidth = FIELD_WIDTH): Coverage[] {
  const seen = new Set<string>()
  return COVERAGES.filter((call) => {
    if (!fits(call, covering(players).length)) return false
    const jobs = jobsIn(runCoverage(players, call, fieldWidth))
    if (seen.has(jobs)) return false
    seen.add(jobs)
    return true
  })
}

const backSpots = ({ back, deep }: Coverage, fieldWidth: number): Position[] =>
  back ? back.map(({ across, y }) => snapToField({ x: across * fieldWidth, y }, undefined, fieldWidth)) : spread(deep, fieldWidth, () => DEEP_SPOT)

// The coverage they're in now, if it's one of these. Drawn by hand, it's the closest one with
// the same number deep.
export function coverageCalled(players: DraftPlayer[], fieldWidth = FIELD_WIDTH): Coverage | undefined {
  const group = covering(players)
  const now = jobsIn(players)
  const same = COVERAGES.find((call) => fits(call, group.length) && jobsIn(runCoverage(players, call, fieldWidth)) === now)
  if (same) return same
  const isDeep = ({ job, zone }: DraftPlayer) => job === 'zone' && zone !== undefined && zone.y >= DEEP
  const deep = group.filter(isDeep).sort((a, b) => a.zone!.x - b.zone!.x)
  const under = group.filter((player) => !isDeep(player))
  const away = (call: Coverage) => backSpots(call, fieldWidth).reduce((sum, { x, y }, i) => sum + Math.hypot(x - deep[i].zone!.x, y - deep[i].zone!.y), 0)
  return COVERAGES.filter((call) => !call.isTwist && call.deep === deep.length && under.length > 0 && under.every(({ job }) => job === call.under))
    .sort((a, b) => away(a) - away(b))[0]
}

const spread = (count: number, fieldWidth: number, y: (i: number) => number): Position[] =>
  Array.from({ length: count }, (_, i) => snapToField({ x: (fieldWidth * (i + 0.5)) / count, y: y(i) }, undefined, fieldWidth))

// Whoever has to stay underneath, if this call says so and there are enough others.
function staying(group: DraftPlayer[], { stays, deep }: Coverage, fieldWidth: number): DraftPlayer[] {
  const backs = group.filter((player) => player.group === 'DB')
  const wide = ({ start }: DraftPlayer) => Math.abs(start.x - fieldWidth / 2)
  const who =
    stays === 'safeties' ? [...backs].sort((a, b) => wide(a) - wide(b)).slice(0, -2)
    : stays === 'left corner' ? [...backs].sort((a, b) => a.start.x - b.start.x).slice(0, 1)
    : []
  return group.length - who.length >= deep ? who : []
}

// Whoever is already deep and close to a spot takes it. The rest cover underneath, left
// to right. Anyone rushing keeps rushing.
export function runCoverage(players: DraftPlayer[], call: Coverage, fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const { under, back, help = [], isBuzz } = call
  const group = covering(players)
  const low = staying(group, call, fieldWidth)
  const deepSpots = backSpots(call, fieldWidth)
  const spots = pairUp(deepSpots, group.filter((player) => !low.includes(player)), (spot, { start, group: position }) =>
    // Depth counts more than width, so the safeties go before the corners.
    Math.abs(spot.x - start.x) / 2 + Math.max(0, DEEP_SPOT - start.y) + (position === 'DB' ? 0 : spot.y < 14 ? 0 : 12),
  )
  const zones = new Map([...spots].map(([spot, player]) => [player.id, { spot, name: back?.[deepSpots.indexOf(spot)].name }]))
  const left = () => group.filter(({ id }) => !zones.has(id)).sort((a, b) => a.start.x - b.start.x)
  for (const { across, y, name } of help) {
    const spot = snapToField({ x: across * fieldWidth, y }, undefined, fieldWidth)
    // A safety does it when there's one to spare. Corners have someone to cover.
    const cost = ({ start, group: position }: DraftPlayer) => Math.abs(spot.x - start.x) + (position === 'DB' ? 0 : 3) - start.y / 2
    const helper = left().sort((a, b) => cost(a) - cost(b))[0]
    if (helper) zones.set(helper.id, { spot, name })
  }
  const rest = left()
  if (under === 'zone') {
    if (isBuzz) {
      const safety = rest.filter((player) => player.group === 'DB').sort((a, b) => b.start.y - a.start.y)[0]
      if (safety) {
        rest.splice(rest.indexOf(safety), 1)
        rest.splice(Math.floor(rest.length / 2) + (safety.start.x > fieldWidth / 2 && rest.length % 2 ? 1 : 0), 0, safety)
      }
    }
    const isFlat = (i: number) => rest.length > 2 && (i === 0 || i === rest.length - 1)
    spread(rest.length, fieldWidth, (i) => (isFlat(i) ? FLAT_SPOT : UNDER_SPOT)).forEach((spot, i) => zones.set(rest[i].id, { spot, name: undefined }))
  }
  return players.map((player) => {
    if (!group.includes(player)) return player
    const still = { ...player, points: [], note: undefined, area: undefined, zoneName: undefined }
    const zone = zones.get(player.id)
    return zone ? { ...still, job: 'zone', zone: zone.spot, ...(zone.name && { zoneName: zone.name }) } : giveJob(still, 'man', fieldWidth)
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
  const before = coverageCalled(players, fieldWidth)
  const isMan = covering(players).filter(({ job }) => job === 'man').length * 2 >= covering(players).length
  const calledOff = new Set(blitzers(players).map(({ id }) => id))
  const next = players.map((player): DraftPlayer => {
    if (ids.includes(player.id)) return { ...player, job: 'rush', points: [], note: undefined }
    return calledOff.has(player.id) ? { ...giveJob(player, isMan ? 'man' : 'zone', fieldWidth), points: [], note: undefined } : player
  })
  return before && fits(before, covering(next).length) ? runCoverage(next, before, fieldWidth) : next
}
