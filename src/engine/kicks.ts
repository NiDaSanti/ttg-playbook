import type { Kick, Play, Player, Position } from '../types/play'
import { FIELD_WIDTH } from './coords'
import type { Ball, Matchup, Outcome, Pass } from './matchup'
import { pathLength, positionAt } from './motion'

// Runs a kick: the snap, the rush, the ball in the air, and the run back. Both teams have to be
// drawn on the play. Like the rest, it shows how the two fit together. It isn't a prediction.

const STEP = 0.05
const COVER_SPEED = 6.7
const RETURN_SPEED = 7.2
const RUSH_SPEED = 6.8
const TURN = 0.2
const TACKLE = 1.1
const CONTACT = 1.3
// How long someone in front of a runner keeps a tackler off, and how far he'll go to do it.
const HOLD = 1.7
const REACH = 9
// How long the kicking team stays in to block after the kick.
const RELEASE = 0.25
// A hand this close to the ball as it leaves is a block, in yards.
const BLOCKED = 1.5
// Everything's over by now, in seconds after the catch.
const LONGEST = 7

// When it's kicked and how long it's in the air, in seconds. `snap` is when the snap gets there,
// and `front` is how far ahead of the kicker a hand can get to it.
const TIMING: Record<Kick['type'], { kicked: number; hang: number; snap?: number; front: number }> = {
  kickoff: { kicked: 1.4, hang: 3.5, front: 0 },
  onside: { kicked: 1.4, hang: 1.2, front: 0 },
  punt: { kicked: 2, hang: 3.9, snap: 0.75, front: 3 },
  'field-goal': { kicked: 1.35, hang: 1.8, snap: 0.45, front: 2 },
}

export const KICK_NAMES: Record<Kick['type'], string> = { kickoff: 'Kickoff', onside: 'Onside kick', punt: 'Punt', 'field-goal': 'Field goal' }
export const isOffTee = ({ type }: Pick<Kick, 'type'>) => type === 'kickoff' || type === 'onside'

const gap = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y)
const toward = (from: Position, to: Position, by: number): Position => {
  const away = gap(from, to)
  return away < 0.001 ? from : { x: from.x + ((to.x - from.x) / away) * by, y: from.y + ((to.y - from.y) / away) * by }
}

type Mover = { player: Player; at: Position; vx: number; vy: number; track: Player['path'] }

function steer(me: Mover, goal: Position, speed: number) {
  const pace = Math.min(speed, gap(me.at, goal) / 0.15)
  const want = toward({ x: 0, y: 0 }, { x: goal.x - me.at.x, y: goal.y - me.at.y }, pace)
  const share = Math.min(1, STEP / TURN)
  me.vx += (want.x - me.vx) * share
  me.vy += (want.y - me.vy) * share
  me.at = { x: me.at.x + me.vx * STEP, y: me.at.y + me.vy * STEP }
}

// Whoever is closest gets picked first. Good enough for blocks, and quick with a whole team.
function nearest(from: Mover[], to: Mover[], reach: number): Map<Mover, Mover> {
  const pairs = from.flatMap((a) => to.map((b) => ({ a, b, away: gap(a.at, b.at) }))).filter(({ away }) => away <= reach).sort((x, y) => x.away - y.away)
  const found = new Map<Mover, Mover>()
  const taken = new Set<Mover>()
  for (const { a, b } of pairs) {
    if (found.has(a) || taken.has(b)) continue
    found.set(a, b)
    taken.add(b)
  }
  return found
}

// Who holds for a field goal: the one drawn as the quarterback.
const holderOf = (players: Player[]) => players.find(({ side, group }) => side === 'offense' && group === 'QB')
const snapperOf = (players: Player[], middle: number) =>
  players.filter(({ side, group }) => side === 'offense' && group === 'OL').sort((a, b) => Math.abs(a.start.x - middle) - Math.abs(b.start.x - middle))[0]

export function runKick(play: Play): Matchup | undefined {
  const { kick, players, fieldWidth = FIELD_WIDTH } = play
  const kicker = players.find(({ id }) => id === kick?.by)
  if (!kick || !kicker) return undefined
  const middle = fieldWidth / 2
  const isTee = isOffTee(kick)
  const { hang, snap, front, ...timing } = TIMING[kick.type]
  // Off a tee, it goes when the kicker gets to the ball.
  let kicked = timing.kicked
  if (isTee) for (let time = 0; time < 3; time += STEP) if (positionAt(kicker, time).y >= -0.5) { kicked = Math.max(0.3, time); break }
  const holder = kick.type === 'field-goal' ? holderOf(players) : undefined
  const from = isTee ? { x: positionAt(kicker, kicked).x, y: 0 } : holder ? { x: holder.start.x, y: holder.start.y + 0.4 } : positionAt(kicker, kicked)
  const lands = kicked + hang
  const returner = kick.type === 'field-goal' ? undefined : players.find(({ id, side }) => id === kick.returner && side === 'defense')

  const movers = players.map((player): Mover => ({ player, at: player.start, vx: 0, vy: 0, track: [{ ...player.start, time: 0 }] }))
  const moverOf = (player?: Player) => movers.find((mover) => mover.player === player)
  const kicking = movers.filter(({ player }) => player.side === 'offense')
  const receiving = movers.filter(({ player }) => player.side === 'defense')
  const back = moverOf(returner)
  const isRushing = ({ player }: Mover) => !isTee && (play.rushers?.includes(player.id) ?? player.group === 'DL')
  const rushers = receiving.filter(isRushing)
  const protectors = kicking.filter(({ player }) => player !== kicker && player !== holder && (player.pathType === 'block' || (player.group === 'OL' && player.path.length === 0)))
  const picked = new Map(protectors.flatMap((mover) => {
    const target = rushers.find(({ player }) => player.id === mover.player.takes?.id)
    return target ? [[mover, target] as const] : []
  }))
  const guards = new Map([...picked, ...nearest(protectors.filter((mover) => !picked.has(mover)), rushers.filter((mover) => ![...picked.values()].includes(mover)), 4.5)])
  // In front of the kicker, where a hand gets to it as it comes up.
  const window = { x: from.x, y: from.y + front }

  let catcher: Mover | undefined
  let blocker: Mover | undefined
  let tackler: Mover | undefined
  // Who blocks whom on the run back, and when each block started.
  let walls = new Map<Mover, Mover>()
  const held = new Map<Mover, number>()
  let leg = 1
  let end = lands + (returner ? LONGEST : 0.7)
  const isFair = returner !== undefined && pathLength(returner.path) < 1

  for (let step = 1; step * STEP <= lands + LONGEST; step++) {
    const time = step * STEP
    const isLoose = time >= lands
    for (const me of kicking) {
      const { player } = me
      const drawn = positionAt(player, time)
      const guard = guards.get(me)
      if (player === kicker && time < kicked + 0.4) me.at = drawn
      else if (player === holder) me.at = player.start
      else if (catcher) {
        if (catcher.player.side === 'offense') { steer(me, me === catcher ? { x: me.at.x, y: me.at.y + 1 } : me.at, 1); continue }
        const since = held.get(me)
        const isHeld = since !== undefined && time - since < HOLD
        // The kicker is the last one back.
        const last = player === kicker
        const lead = Math.min(0.6, gap(me.at, catcher.at) / 14)
        const spot = { x: catcher.at.x + catcher.vx * lead, y: catcher.at.y + catcher.vy * lead }
        steer(me, last && gap(me.at, catcher.at) > 7 ? { x: spot.x, y: me.at.y } : spot, isHeld ? 1.2 : last ? 5 : COVER_SPEED)
        if (!isHeld && gap(me.at, catcher.at) < TACKLE) tackler ??= me
      } else if (!isTee && time < kicked + RELEASE && guard) {
        const spot = toward(guard.at, from, 0.9)
        steer(me, { x: spot.x, y: Math.min(spot.y, player.start.y + 0.3) }, 5)
      } else if (time <= (player.path.at(-1)?.time ?? 0)) me.at = gap(me.at, drawn) > 0.6 ? toward(me.at, drawn, 8 * STEP) : drawn
      else if (time > kicked + RELEASE && player !== kicker && kick.type !== 'field-goal') {
        // Down the field in a lane, and closing in, but not on top of him before he has it.
        const goal = { x: kick.to.x + (player.start.x - kick.to.x) * 0.35, y: kick.to.y - 5 }
        steer(me, kick.type === 'onside' ? kick.to : goal, COVER_SPEED)
      }
    }
    for (const me of receiving) {
      const { player } = me
      if (me === back) {
        if (!catcher) steer(me, kick.to, 6)
        else if (me === catcher) {
          if (isFair) { steer(me, me.at, 1); continue }
          const path = player.path
          while (leg < path.length && gap(me.at, path[leg]) < 1.2) leg++
          steer(me, path[leg] ?? { x: me.at.x, y: -14.5 }, RETURN_SPEED)
        }
        continue
      }
      if (rushers.includes(me) && time < kicked + 0.35) {
        const guard = [...guards].find(([, rusher]) => rusher === me)?.[0]
        const isHeld = guard !== undefined && gap(guard.at, me.at) < CONTACT
        const drawn = time < 0.5 && pathLength(player.path) > 1 ? positionAt(player, time + 0.3) : window
        steer(me, drawn, isHeld ? 0.6 : RUSH_SPEED)
        if (!isHeld && time <= kicked && time > kicked - 0.15 && gap(me.at, window) < BLOCKED) blocker ??= me
        continue
      }
      const target = walls.get(me)
      if (catcher && catcher.player.side === 'defense' && target) {
        steer(me, toward(target.at, catcher.at, 0.9), 6.4)
        if (gap(me.at, target.at) < CONTACT && !held.has(target)) held.set(target, time)
      } else if (kick.type === 'onside' && time > kicked) steer(me, kick.to, 6.2)
      else if (time <= (player.path.at(-1)?.time ?? 0)) me.at = positionAt(player, time)
      else steer(me, me.at, 2)
    }
    for (const mover of movers) {
      mover.at = { x: Math.min(fieldWidth, Math.max(0, mover.at.x)), y: Math.min(39.9, Math.max(-14.9, mover.at.y)) }
      mover.track.push({ ...mover.at, time })
    }
    if (blocker && time >= kicked) { end = time + 0.9; if (time >= kicked + 0.9) { end = time; break } continue }
    if (isLoose && !catcher && kick.type !== 'field-goal') {
      // Whoever it was kicked to, if he got there. If not, whoever's closest.
      const near = [...movers].sort((a, b) => gap(a.at, kick.to) - gap(b.at, kick.to))[0]
      catcher = back && gap(back.at, kick.to) < 2 && kick.type !== 'onside' ? back : near
      walls = nearest(receiving.filter((mover) => mover !== catcher), kicking.filter(({ player }) => player !== kicker), REACH)
      if (catcher !== back) end = lands + 0.8
    }
    const isOver = catcher && (tackler || (isFair && time > lands + 0.6) || (catcher === back && catcher.at.y < -14))
    if (isOver || time >= end) { end = time; break }
  }

  const kickedYards = Math.round(Math.max(0, kick.to.y))
  const outcome: Outcome = {
    type: 'kick',
    kick: kick.type,
    yards: kickedYards,
    ...(blocker ? { result: 'blocked' as const, who: blocker.player }
      : kick.type === 'field-goal' ? { result: 'good' as const, seconds: kicked }
      : catcher && catcher !== back ? { result: 'loose' as const, who: catcher.player }
      : isFair ? { result: 'caught' as const, who: catcher?.player }
      : { result: 'returned' as const, who: catcher?.player, back: Math.max(0, Math.round(kick.to.y - (catcher?.at.y ?? kick.to.y))), isStopped: tackler !== undefined }),
  }

  // The ball: the snap, the kick, and then whoever has it.
  const beside = ({ x, y }: Position) => ({ x: x + 0.75, y: y + 0.55 })
  const tee = holder || isTee ? { x: from.x + 0.3, y: from.y } : beside(from)
  const snapper = snapperOf(players, middle)
  const spot = snapper ? { x: snapper.start.x, y: 0 } : { x: middle, y: 0 }
  const share = (a: Position, b: Position, n: number) => ({ x: a.x + (b.x - a.x) * n, y: a.y + (b.y - a.y) * n })
  // A blocked one bounces off to the side.
  const stray = { x: Math.min(fieldWidth, window.x + 5), y: window.y - 3 }
  const path: Player['path'] = []
  for (let step = 0; step * STEP <= end + 0.001; step++) {
    const time = step * STEP
    const at =
      time < kicked ? (snap === undefined ? tee : share(spot, tee, Math.min(1, time / snap)))
      : blocker ? (time < kicked + 0.15 ? share(tee, window, (time - kicked) / 0.15) : share(window, stray, Math.min(1, (time - kicked - 0.15) / 0.7)))
      : time < lands || !catcher ? share(tee, kick.type === 'field-goal' ? kick.to : beside(kick.to), Math.min(1, (time - kicked) / hang))
      : beside(positionAt({ ...catcher.player, path: catcher.track }, time))
    path.push({ x: round(at.x), y: round(at.y), time: round(time) })
  }
  const ball: Ball = { start: { x: path[0].x, y: path[0].y }, path }
  const landing = blocker ? stray : kick.to
  const pass: Pass = {
    time: kicked,
    arrives: blocker ? kicked + 0.85 : lands,
    receiver: blocker || !catcher ? kicker : catcher.player,
    space: 0,
    to: landing,
    isMissed: blocker !== undefined || !catcher || undefined,
    kick: { from, snap, type: kick.type, isBlocked: blocker !== undefined },
  }
  return {
    play: { ...play, players: movers.map(({ player, track }) => ({ ...player, motion: undefined, path: thin(track.filter(({ time }) => time <= end + 0.001)) })) },
    ball,
    pass,
    outcome,
  }
}

const round = (value: number) => Math.round(value * 100) / 100

// Every fourth spot is enough to draw from, along with the last.
const thin = (track: Player['path']): Player['path'] =>
  track.filter((_, i) => i % 3 === 0 || i === track.length - 1).map(({ x, y, time }) => ({ x: round(x), y: round(y), time: round(time) }))

type KickOutcome = Extract<Outcome, { type: 'kick' }>
const count = (n: number) => `${n} yard${n === 1 ? '' : 's'}`

export function describeKick({ kick, yards, result, who, back = 0, isStopped, seconds = 0 }: KickOutcome): string {
  const name = who?.label ?? 'Somebody'
  if (result === 'blocked') return `${name} gets there and blocks the ${kick === 'field-goal' ? 'kick' : 'punt'}.`
  if (result === 'good') return `The kick is away in ${seconds.toFixed(1)} seconds, before the rush gets there.`
  if (result === 'loose') return who?.side === 'offense' ? `${name} gets to it first, so the kicking team keeps the ball.` : `${name} falls on it for the receiving team.`
  if (result === 'caught') return `${name} catches it ${count(yards)} downfield and stays there.`
  if (isStopped && back === 0) return `${name} catches it ${count(yards)} downfield and is tackled right there.`
  return isStopped ? `${name} catches it ${count(yards)} downfield and brings it back ${count(back)}.` : `${name} catches it ${count(yards)} downfield and nobody stops the run back.`
}

// What someone does on a kick, read from the drawing.
export function kickJob(player: Player, { kick, players, rushers = [], fieldWidth = FIELD_WIDTH }: Play): string | undefined {
  if (!kick) return undefined
  const { id, side, group, pathType, path } = player
  const returner = players.find((other) => other.id === kick.returner)
  if (id === kick.by) {
    if (kick.type === 'field-goal') return 'Watch the spot, not the posts. Kick it as soon as the ball is down.'
    if (kick.type === 'onside') return 'Kick the top half of the ball so it bounces high, about 10 yards away.'
    const place = kick.to.x < fieldWidth * 0.3 ? ' to the left' : kick.to.x > fieldWidth * 0.7 ? ' to the right' : ' down the middle'
    return `${kick.type === 'punt' ? 'Catch the snap, take your steps and punt it' : 'Kick it deep'}${place}. Then stay back in case someone gets through.`
  }
  if (id === kick.returner && kick.type !== 'field-goal') return path.length > 1 ? 'Catch it first. Then follow your blockers up the path.' : 'Wave for a fair catch, and catch it.'
  if (side === 'offense') {
    if (kick.type === 'field-goal' && group === 'QB') return 'Catch the snap and put it down on the spot, laces away from the kicker.'
    if (player === snapperOf(players, fieldWidth / 2)) return `Snap it hard, then block.${kick.type === 'punt' ? ' Run down once it’s kicked.' : ''}`
    if (kick.type === 'field-goal') return 'Hold the inside gap. Don’t move your feet back.'
    if (kick.type === 'onside') return 'Get to the ball after it goes 10 yards. Let the first two block and the next two grab it.'
    if (pathType === 'block' || path.length === 0) return 'Block until it’s kicked, then run down in your lane.'
    return kick.type === 'punt' ? 'Get downfield fast and be there when it’s caught.' : 'Run down in your lane, and don’t let anyone outside you.'
  }
  if (rushers.includes(id) && !isOffTee(kick)) return `Rush the kick. Aim for a spot in front of the ${kick.type === 'punt' ? 'punter' : 'ball'}, not the kicker.`
  if (kick.type === 'onside') return 'Get to the ball and fall on it.'
  if (kick.type === 'field-goal') return 'Stay home and watch for a fake.'
  return returner ? `Run back, then block for ${returner.label}.` : 'Run back and block.'
}
