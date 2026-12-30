import type { Play, Player } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { coverCost } from './pairs'

// Plays where the quarterback decides after the snap. He watches one defender, and does the
// opposite of what that defender does.

export type Decision = {
  // Who he watches, and whether that defender goes after the back.
  key: Player
  goes: boolean
  does: 'give' | 'keep' | 'throw'
}

// A lineman whose path goes this far inside is leaving the edge.
const INSIDE = 0.7
// More than four coming is a blitz, and the end crashes to make room for someone outside him.
const BLITZ = 5
// Zones this close to the middle belong to someone who has to help against the run.
const BOX = 9

function endOf(defense: Play, side: number): Player | undefined {
  const front = defense.players.filter((player) => player.side === 'defense' && player.start.y < 3 && (player.group === 'DL' || defense.rushers?.includes(player.id)))
  return front.sort((a, b) => (b.start.x - a.start.x) * side)[0]
}

function backerOf(defense: Play, middle: number, side: number): Player | undefined {
  const inside = defense.players.filter(
    ({ side: team, group, start }) => team === 'defense' && group !== 'DL' && start.y >= 1 && start.y < 9 && Math.abs(start.x - middle) < 11,
  )
  // The linebacker between the run and the throw.
  const from = ({ start, group }: Player) => Math.abs(start.x - (middle + side * 5)) + (group === 'LB' ? 0 : 3)
  return inside.sort((a, b) => from(a) - from(b))[0]
}

function leaves(key: Player, play: Play, defense: Play, middle: number): boolean {
  const isRushing = defense.rushers?.includes(key.id) ?? key.group === 'DL'
  if (play.decide!.key === 'end') {
    const end = key.path.at(-1) ?? key.start
    const inward = (key.start.x - end.x) * Math.sign(key.start.x - middle)
    return inward > INSIDE || (defense.rushers?.length ?? 0) >= BLITZ
  }
  if (isRushing) return true
  if (key.covers === 'man') {
    // Covering the back takes him to the run. Covering anyone else takes him away from it.
    const catchers = play.players.filter(({ side, group }) => side === 'offense' && ['WR', 'TE', 'RB'].includes(group))
    return catchers.sort((a, b) => coverCost(key, a) - coverCost(key, b))[0]?.group === 'RB'
  }
  const zone = typeof key.covers === 'object' ? key.covers : (key.path.at(-1) ?? key.start)
  return Math.abs(zone.x - middle) < BOX && zone.y < 12
}

// The play as it's run against this defense, with the choice made.
export function runDecision(play: Play, defense: Play): { play: Play; decision?: Decision } {
  const { decide, ballCarrier, passTo, players } = play
  if (!decide || !ballCarrier) return { play }
  // With nobody to watch, the back gets it.
  const give: Play = { ...play, decide: undefined, passTo: undefined, moves: undefined }
  const middle = (play.fieldWidth ?? FIELD_WIDTH) / 2
  const quarterback = players.find(({ group, side }) => group === 'QB' && side === 'offense')
  const back = players.find(({ id }) => id === ballCarrier)
  const target = players.find(({ id }) => id === passTo)
  if (!quarterback || !back || (decide.then === 'throw' && !target)) return { play: give }
  const shiftOf = ({ path, start }: Player) => (path.at(-1)?.x ?? start.x) - start.x
  const keeps = shiftOf(quarterback)
  // Away from the back, unless the quarterback's own path says otherwise.
  const side = decide.key === 'backer' ? Math.sign((target?.start.x ?? middle) - middle) || 1 : Math.sign(Math.abs(keeps) > 1 ? keeps : -shiftOf(back)) || 1
  const key = decide.key === 'end' ? endOf(defense, side) : backerOf(defense, middle, side)
  if (!key) return { play: give }
  const goes = leaves(key, play, defense, middle)
  if (!goes) return { play: give, decision: { key, goes, does: 'give' } }
  const fake: Play = { ...give, moves: [{ to: ballCarrier, how: 'fake' }] }
  return decide.then === 'keep'
    ? { play: { ...fake, ballCarrier: quarterback.id }, decision: { key, goes, does: 'keep' } }
    : { play: { ...fake, ballCarrier: undefined, passTo }, decision: { key, goes, does: 'throw' } }
}

// Why the ball went where it did.
export function whyOf({ key, goes, does }: Decision, quarterback: string, back: string): string {
  const what = goes ? `${key.label} goes after ${back}` : `${key.label} stays home`
  return `${what}, so ${does === 'give' ? `${back} gets it` : does === 'keep' ? `${quarterback} keeps it` : `${quarterback} throws it`}.`
}
