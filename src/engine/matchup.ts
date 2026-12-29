import { coverCost, describe, findMatches, pairUp } from './pairs'
import { canBeHot, type Play, type Player, type Position } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { jobOf } from './jobs'
import { passSet } from './line'
import { pathLength, playDuration, positionAt, stopPlayersAt } from './motion'
import { runOptions } from './options'
import { ORDINALS } from './reads'

// Runs any offensive play against any defense. The offense follows its drawing.
// The defense lines up to it, covers, rushes, gets blocked and chases the ball.
// It's a picture of how the two fit together, not a prediction.

export type Outcome =
  // `isHot` when the rush forced it. `read` is 1 for the first one the quarterback looks at.
  | { type: 'open'; receiver: Player; yards: number; space: number; isHot?: boolean; read?: number; isPicked?: boolean }
  // `hot` was thrown to because of the rush, with a defender right there.
  // `picked` was thrown to because the coach said so.
  | { type: 'covered'; hot?: Player; picked?: Player }
  | { type: 'sack'; time: number }
  | { type: 'run'; carrier: Player; yards: number; tackled: boolean }
  // The defense was drawn to stop exactly this play.
  | { type: 'stopped' }

export type Ball = { start: Position; path: Player['path'] }

export type Matchup = {
  // Both teams on one field. The opponent's ids are changed so none are shared.
  play: Play
  ball?: Ball
  // The throw, if there is one.
  pass?: Pass
  outcome?: Outcome
  // Whoever took their second assignment, because of what this defense showed.
  optioned?: Player[]
}

// `to` is where it's caught, and `space` how far the nearest defender is from it.
// `isMissed` when a defender is close enough to knock it down.
export type Pass = { time: number; arrives: number; receiver: Player; space: number; to: Position; isHot?: boolean; read?: number; isMissed?: boolean; isPicked?: boolean }

// A play run with nobody throwing, so any throw can be tried and judged.
export type Rehearsal = {
  play: Play
  receivers: Player[]
  // When the rush gets there, or the play is over.
  limit: number
  isSack: boolean
  // What happens if it goes to this receiver now. A higher score is a better throw.
  tryThrow: (receiverId: string, time: number) => (Pass & { score: number }) | undefined
  // The throw he should make: hot if the rush is fast, or else the first read to come open.
  best?: Pass
  ballFor: (pass?: Pass) => Ball | undefined
}

const STEP = 0.05
// Yards per second.
export const SPEED = { DL: 5.2, LB: 6, DB: 6.8 }
const BLOCKER_SPEED = 5.5
const BALL_SPEED = 20
// Seconds the longest throw is in the air, and a moment to see the catch.
const FLIGHT = 2.6
// How quickly a player can change direction, in seconds.
const TURN = 0.22
// Seconds before a defender sees that it's a run, or that the ball is thrown.
const READ_RUN = { DL: 0.3, LB: 0.55, DB: 0.9 }
const READ_THROW = 0.25
// How long a rusher follows what was drawn, in seconds.
const FIRST_STEPS = 0.6
// A play-action fake holds linebackers for this long.
const FAKE = 0.8
const CONTACT = 1.25
// How close two linemen stand.
const SHOULDERS = 1.6
const TACKLE = 1
// How long a blocker keeps a defender out of a run.
const HOLD = 2.2
// Two blockers hold him this many times as long.
const DOUBLE = 1.5
// How far a blocker goes from his spot to pick up a rusher.
const BLOCK_REACH = 4.4
// A receiver with this much room, in yards, is open.
export const OPEN = 2.5
// A rush that gets there sooner than this is a fast one, so the ball goes to the hot route.
export const FAST_RUSH = 3
// Zone defenders this deep keep everyone in front of them.
const DEEP = 10

const sub = (a: Position, b: Position) => ({ x: a.x - b.x, y: a.y - b.y })
const gap = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y)
const toward = (from: Position, to: Position, by: number): Position => {
  const d = gap(from, to)
  return d < 0.001 ? from : { x: from.x + ((to.x - from.x) / d) * by, y: from.y + ((to.y - from.y) / d) * by }
}
const velocityOf = (player: Player, time: number): Position => {
  const v = sub(positionAt(player, time + 0.1), positionAt(player, time))
  return { x: v.x / 0.1, y: v.y / 0.1 }
}

type Mover = { player: Player; at: Position; velocity: Position; track: Player['path'] }

function moverOf(player: Player): Mover {
  return { player, at: player.start, velocity: { x: 0, y: 0 }, track: [{ ...player.start, time: 0 }] }
}

function steer(mover: Mover, goal: Position, speed: number) {
  const away = gap(goal, mover.at)
  const wanted = toward({ x: 0, y: 0 }, sub(goal, mover.at), Math.min(speed, away / 0.2))
  const share = Math.min(1, STEP / TURN)
  mover.velocity = {
    x: mover.velocity.x + (wanted.x - mover.velocity.x) * share,
    y: mover.velocity.y + (wanted.y - mover.velocity.y) * share,
  }
  mover.at = { x: mover.at.x + mover.velocity.x * STEP, y: mover.at.y + mover.velocity.y * STEP }
}

// Who runs with the ball, if it's a run. A coach's own play doesn't say, but when only
// one back has a path and everyone else blocks, that's a run.
function carrierOf(play: Play, offense: Player[]): Player | undefined {
  if (play.ballCarrier) return offense.find(({ id }) => id === play.ballCarrier)
  if (play.kind || play.passTo) return undefined
  const running = offense.filter(
    ({ group, pathType, path }) => group !== 'QB' && pathType !== 'block' && path.length > 0,
  )
  return running.length === 1 && running[0].group === 'RB' ? running[0] : undefined
}

function isRusher(player: Player, play: Play): boolean {
  return play.rushers ? play.rushers.includes(player.id) : rushesByPath(player)
}

// For a drawn defender nobody gave a job: rushing is read from where his path ends.
export function rushesByPath(player: Pick<Player, 'group' | 'path'>): boolean {
  const end = player.path.at(-1)
  return end ? end.y < 1 || (player.group === 'DL' && end.y < 3) : player.group === 'DL'
}

// A path that keeps only the points where the movement changes.
function simplify(track: Player['path']): Player['path'] {
  const keep = (from: number, to: number): Player['path'] => {
    let worst = 0
    let index = 0
    for (let i = from + 1; i < to; i++) {
      const share = (track[i].time - track[from].time) / (track[to].time - track[from].time)
      const straight = {
        x: track[from].x + (track[to].x - track[from].x) * share,
        y: track[from].y + (track[to].y - track[from].y) * share,
      }
      const off = gap(straight, track[i])
      if (off > worst) [worst, index] = [off, i]
    }
    if (worst < 0.12) return [track[to]]
    return [...keep(from, index), ...keep(index, to)]
  }
  if (track.length < 2 || track.every((point) => gap(point, track[0]) < 0.1)) return []
  const round = (n: number) => Math.round(n * 100) / 100
  return [
    track[0],
    ...keep(0, track.length - 1).map(({ x, y, time }) => ({ x: round(x), y: round(y), time: round(time) })),
  ]
}

// Where the defense lines up against this formation.
function lineUp(defenders: Player[], defense: Play, targets: Map<Player, Player>, receivers: Player[], width: number): Player[] {
  const middle = width / 2
  const [boxLeft, boxRight] = [middle - 7.2, middle + 7.2]
  return defenders.map((player) => {
    if (isRusher(player, defense)) return player
    const { start } = player
    const target = targets.get(player)
    let x = start.x
    if (target && target.group !== 'RB') {
      const lean = target.start.x < middle ? 0.5 : -0.5
      if (Math.abs(start.x - target.start.x) > 3) x = target.start.x + lean
    } else if (player.group !== 'DB' && !receivers.some((r) => Math.abs(r.start.x - start.x) < 4)) {
      // Nobody is out there, so come in and help against the run.
      x = Math.min(boxRight, Math.max(boxLeft, x))
    }
    return x === start.x ? player : { ...player, start: { x, y: start.y } }
  })
}

type Scene = {
  offense: Player[]
  defenders: Player[]
  offensePlay: Play
  defensePlay: Play
  receivers: Player[]
  targets: Map<Player, Player>
  // Blocks the coach picked: the blocker, and who gets blocked.
  marks: Map<Player, Player>
  carrier?: Player
  quarterback?: Player
}

type Frame = { time: number; defense: Position[] }

type Take = {
  movers: Map<Player, Mover>
  frames: Frame[]
  // When a defender got to the quarterback or the runner.
  sack?: number
  tackle?: number
  end: number
}

// When the runner gets the ball: when he and the quarterback are closest.
function handoffTime(carrier: Player, quarterback: Player | undefined): number {
  if (!quarterback) return 0
  let best = { time: 0, d: Infinity }
  for (let time = 0; time <= 1.5; time += STEP) {
    const d = gap(positionAt(carrier, time), positionAt(quarterback, time))
    if (d < best.d - 0.01) best = { time, d }
  }
  return best.time
}

// Everyone plays it out. A rehearsal keeps going after a sack, so a throw in the air at
// the time can still be judged.
function act(scene: Scene, thrown?: Pass, isRehearsal = false): Take {
  const { offense, defenders, offensePlay, defensePlay, receivers, targets, marks, carrier, quarterback } = scene
  const isFake = offensePlay.kind === 'play-action'
  const middle = (offensePlay.fieldWidth ?? FIELD_WIDTH) / 2
  const movers = new Map<Player, Mover>([...offense, ...defenders].map((player) => [player, moverOf(player)]))
  const mover = (player: Player) => movers.get(player)!
  const defense = defenders.map(mover)
  const rushers = new Set(defenders.filter((player) => isRusher(player, defensePlay)))
  const handoff = carrier ? handoffTime(carrier, quarterback) : Infinity

  // Linemen block, and so does anyone drawn blocking.
  const line = offense.filter(({ group }) => group === 'OL')
  const blockers = offense.filter(
    ({ group, path, pathType }) => pathType === 'block' || (group === 'OL' && path.length === 0),
  )
  // A lineman with nobody to block still sets up. A flag center was never told to.
  const sets = new Map(
    carrier ? [] : line.flatMap((player) =>
      player.path.length === 0 && (player.pathType === 'block' || line.length > 1) ? [[player, { ...player, path: passSet(player, line, middle) }] as const] : [],
    ),
  )
  const post = (player: Player) => (carrier ? (player.path.at(-1) ?? player.start) : player.start)
  const blockable = carrier ? defenders : defenders.filter((player) => rushers.has(player))
  // What the coach picked comes first. In pass protection it only counts if they rush.
  const picked = [...marks].filter(([blocker, defender]) => blockers.includes(blocker) && blockable.includes(defender))
  const isPicked = new Set(picked.flat())
  const isFree = (player: Player) => !isPicked.has(player)
  const blocks = pairUp(blockers.filter(isFree), blockable.filter(isFree), (blocker, defender) => {
    const isLine = blocker.group === 'OL' || blocker.group === 'TE'
    const reach = blocker.group === 'WR' ? 7 : carrier ? 3.6 : isLine ? BLOCK_REACH : 5
    const d =
      isLine && !carrier
        ? Math.abs(post(blocker).x - defender.start.x)
        : Math.min(gap(post(blocker), defender.start), gap(blocker.start, defender.start))
    // The men on the line come first.
    return d > reach ? Infinity : d + (defender.start.y < 2.6 || blocker.group === 'WR' ? 0 : 8)
  })
  // On a run, anyone who doesn't pull goes straight at his man.
  const pulls = (player: Player) => pathLength(player.path) > 4.8
  for (const [blocker, defender] of picked) blocks.set(blocker, defender)
  const blockersOf = (defender: Player) => [...blocks].flatMap(([blocker, other]) => (other === defender ? [blocker] : []))
  const holdOf = (defender: Player) => HOLD * (blockersOf(defender).length > 1 ? DOUBLE : 1)
  const contact = new Map<Player, number>()

  // A rehearsal goes on long enough for a late throw to come down.
  // So does one that was always going to him, after he's done running.
  const last = Math.max(playDuration(offensePlay), 2.5, thrown?.isPicked ? thrown.arrives + 0.55 : 0) + (isRehearsal ? FLIGHT : 0)
  const frames: Frame[] = [{ time: 0, defense: defense.map(({ at }) => at) }]
  let sack: number | undefined
  let tackle: number | undefined
  let end = last

  for (let step = 1; step * STEP <= last + 0.001; step++) {
    const time = step * STEP
    const spot = (player: Player) => mover(player).at

    for (const player of offense) {
      const me = mover(player)
      let defender = blocks.get(player)
      if (carrier && blockers.includes(player) && pulls(player) && !(defender && contact.has(defender))) {
        // A lead blocker takes the first free defender in his way.
        const free = defenders
          .filter((other) => blockersOf(other).length === 0 && gap(spot(other), me.at) < 3.2)
          .sort((a, b) => gap(spot(a), me.at) - gap(spot(b), me.at))[0]
        if (free) {
          defender = free
          blocks.set(player, free)
        }
      }
      const isNear = defender !== undefined && gap(spot(defender), me.at) < 3.2
      const drawn = positionAt(sets.get(player) ?? player, time)
      const done = time >= (player.path.at(-1)?.time ?? 0.15)
      if (defender && (contact.has(defender) || done || (carrier && (isNear || !pulls(player))))) {
        // Stay between the defender and whoever has the ball.
        const guard = carrier ?? quarterback
        const goal = guard ? toward(spot(defender), spot(guard), 0.95) : spot(defender)
        const held = contact.get(defender)
        // Pass blockers give ground, but never chase upfield.
        const lowest = carrier ? goal : { x: goal.x, y: Math.min(goal.y, Math.max(player.start.y, -0.2)) }
        if (held === undefined || time - held < holdOf(defender) || !carrier) steer(me, lowest, BLOCKER_SPEED)
      } else me.at = me.track.length > 1 && gap(me.at, drawn) > 0.6 ? toward(me.at, drawn, 8 * STEP) : drawn
    }

    spread(blockers.filter(({ group }) => group === 'OL').map(mover))

    const hasBall = carrier && time >= handoff ? carrier : undefined
    const isThrown = thrown && time >= thrown.time + READ_THROW

    for (const player of defenders) {
      const me = mover(player)
      const group = player.group === 'DL' || player.group === 'LB' ? player.group : 'DB'
      const top = SPEED[group]
      const rushes = rushers.has(player)
      let goal = me.at
      let speed = top

      if (carrier && (time > handoff + READ_RUN[group] - 0.3 || rushes) && time > READ_RUN[group] * (rushes ? 0.4 : 1)) {
        // Run: get to where the runner is going.
        const lead = Math.min(0.7, gap(me.at, spot(carrier)) / 14)
        const heading = velocityOf(carrier, time)
        const ahead = { x: spot(carrier).x + heading.x * lead, y: spot(carrier).y + heading.y * lead }
        // The last man stays in front instead of running past.
        const isLast = !rushes && player.start.y >= DEEP
        goal = isLast && spot(carrier).y < me.at.y - 4 ? { x: ahead.x, y: Math.max(6, me.at.y - 3) } : ahead
        if (isLast) speed = top * 0.8
        // Linebackers wait to see where it's going.
        else if (!rushes && spot(carrier).y < -1) speed = top * 0.65
      } else if (isThrown && !rushes) {
        goal = gap(me.at, thrown.to) < 14 ? (time < thrown.arrives ? thrown.to : spot(thrown.receiver)) : me.at
      } else if (rushes) {
        // A slant or a twist comes first, then everyone goes for the quarterback.
        if (time < FIRST_STEPS && !defensePlay.beats && player.group === 'DL' && pathLength(player.path) > 1) goal = positionAt(player, time + 0.25)
        else if (time > 0.15 && quarterback) goal = spot(quarterback)
      } else {
        const target = targets.get(player)
        const bites = isFake && time < FAKE && (group === 'LB' || (player.start.y < 12 && Math.abs(player.start.x - middle) < 12))
        if (bites && (!target || target.group === 'RB')) {
          goal = { x: me.at.x + (middle - me.at.x) * 0.2, y: Math.max(1.5, player.start.y - 2.5) }
          speed = 3.5
        } else if (time > 0.2) {
          goal = target ? shadow(me, target, time) : zoneSpot(player, me, receivers, time)
          if (!target) speed = top * 0.9
        }
      }

      if (!contact.has(player) && blockersOf(player).some((blocker) => gap(me.at, spot(blocker)) < CONTACT)) contact.set(player, time)
      const since = contact.get(player)
      const isHeld = since !== undefined && (!carrier || time - since < holdOf(player))
      if (isHeld) {
        me.velocity = { x: me.velocity.x * 0.7, y: me.velocity.y * 0.7 }
        speed = 0.7
      }
      steer(me, goal, speed)

      if (!isHeld) {
        if (hasBall && tackle === undefined && gap(me.at, spot(hasBall)) < TACKLE) tackle = time
        if (rushes && !carrier && quarterback && sack === undefined && gap(me.at, spot(quarterback)) < TACKLE + 0.2) sack = time
        if (thrown && !thrown.isMissed && time > thrown.arrives + 0.1 && tackle === undefined && gap(me.at, spot(thrown.receiver)) < TACKLE) tackle = time
      }
    }

    for (const one of movers.values()) one.track.push({ ...one.at, time })
    frames.push({ time, defense: defense.map(({ at }) => at) })
    if (tackle !== undefined || (sack !== undefined && !isRehearsal && (!thrown || sack < thrown.time))) {
      end = time
      break
    }
    // A catch gets a moment to be seen, and then as long as the receiver keeps running.
    const receiverDone = thrown && (thrown.isMissed || time >= (thrown.receiver.path.at(-1)?.time ?? 0))
    if (thrown && receiverDone && time >= thrown.arrives + 0.5) {
      end = time
      break
    }
    if (carrier && time >= (carrier.path.at(-1)?.time ?? 0)) {
      end = time
      break
    }
  }
  return { movers, frames, sack, tackle, end }
}

// Linemen stand side by side, not on top of each other.
function spread(line: Mover[]) {
  for (const [i, a] of line.entries()) {
    for (const b of line.slice(i + 1)) {
      const apart = gap(a.at, b.at)
      if (apart >= SHOULDERS || apart < 0.001) continue
      const push = Math.min(0.12, (SHOULDERS - apart) / 2)
      const [from, to] = [a.at, b.at]
      a.at = toward(from, to, -push)
      b.at = toward(to, from, -push)
    }
  }
}

// Man coverage: keep some room while he runs at you, then go with him.
function shadow(me: Mover, target: Player, time: number): Position {
  const at = positionAt(target, time)
  const heading = velocityOf(target, time - 0.15)
  const cushion = me.at.y - at.y
  if (heading.y > 3 && cushion > 2.5) {
    return { x: at.x, y: cushion > 4.5 ? me.at.y : me.at.y + 0.7 }
  }
  return { x: at.x + heading.x * 0.15, y: at.y + (heading.y > 3 ? 1 : heading.y * 0.15) }
}

// Zone coverage: go to the spot, and lean to whoever comes into the area.
function zoneSpot(player: Player, me: Mover, receivers: Player[], time: number): Position {
  const middle =
    typeof player.covers === 'object' ? player.covers : (player.path.at(-1) ?? player.start)
  const isDeep = middle.y >= DEEP
  const reach = isDeep ? 9 : 6
  const near = receivers
    .map((receiver) => {
      const heading = velocityOf(receiver, time - 0.15)
      const at = positionAt(receiver, time)
      return { at: { x: at.x + heading.x * 0.3, y: at.y + heading.y * 0.3 } }
    })
    .filter(({ at }) => (isDeep ? Math.abs(at.x - middle.x) < reach && at.y > 7 : gap(at, middle) < reach && at.y > -1))
    .sort((a, b) => (isDeep ? b.at.y - a.at.y : gap(a.at, me.at) - gap(b.at, me.at)))[0]
  if (!near) return middle
  if (isDeep) {
    return { x: middle.x + (near.at.x - middle.x) * 0.75, y: Math.max(middle.y, near.at.y + 2) }
  }
  return { x: middle.x + (near.at.x - middle.x) * 0.7, y: middle.y + (near.at.y - middle.y) * 0.7 }
}

// How close the nearest defender is to the throw, and to where it's caught.
function spaceFor(from: Position, to: Position, defense: Position[]): number {
  const length = gap(from, to)
  return Math.min(
    ...defense.map((at) => {
      const around = gap(at, to)
      if (length > 18 || length < 6 || at.y < 1) return around
      const along = ((at.x - from.x) * (to.x - from.x) + (at.y - from.y) * (to.y - from.y)) / length
      if (along < 5 || along > length) return around
      const lane = gap(at, toward(from, to, along))
      // A defender in the way counts like one standing next to the receiver.
      return lane < 1 ? Math.min(around, lane + 0.5) : around
    }),
  )
}

// The quarterback's best throw before the rush gets there.
function findThrow(scene: Scene, take: Take, from = scene.receivers, isHot = false, room = OPEN): Pass | undefined {
  const { quarterback, offensePlay } = scene
  if (!quarterback) return undefined
  const setAt = quarterback.path.at(-1)?.time ?? 0
  // A hot throw doesn't wait for the full drop.
  const earliest = isHot ? 0.6 : Math.max(0.9, setAt * 0.8)
  const latest = Math.min(take.sack ?? Infinity, playDuration(offensePlay)) - 0.15
  let best: (Pass & { score: number }) | undefined
  for (const receiver of from) {
    if (receiver.path.length === 0) continue
    const done = receiver.path.at(-1)!.time
    for (let time = earliest; time <= latest; time += 0.1) {
      const { isCatchable, ...pass } = throwTo(scene, take, quarterback, receiver, time)
      if (!isCatchable || pass.arrives > done + 0.4) continue
      const score = pass.score - (time - earliest) * (isHot ? 2 : 0.35)
      if (pass.space >= room && (!best || score > best.score)) best = { ...pass, score }
    }
  }
  return best
}

// The first of his reads to come open. If none do, it's whoever else is.
function followReads(scene: Scene, take: Take): Pass | undefined {
  const { reads = [] } = scene.offensePlay
  const hot = throwHot(scene, take)
  if (hot) return hot
  for (const [i, id] of reads.entries()) {
    const pass = findThrow(scene, take, scene.receivers.filter((receiver) => receiver.id === id))
    if (pass) return { ...pass, read: i + 1 }
  }
  return findThrow(scene, take)
}

// The quick throw when the rush is fast. Any `room` will do if it's that or a sack.
function throwHot(scene: Scene, take: Take, room = OPEN): Pass | undefined {
  if (take.sack === undefined || take.sack > FAST_RUSH) return undefined
  const hot = scene.receivers.filter(({ id }) => id === scene.offensePlay.hotReceiver)
  const pass = findThrow(scene, take, hot, true, room)
  return pass && { ...pass, isHot: true, isMissed: pass.space < OPEN || undefined }
}

// The throw the coach picked. It goes to him when he's open, or when he's closest to it. Only a
// sack stops it.
function throwPicked(scene: Scene, take: Take): Pass | undefined {
  const { quarterback, offensePlay } = scene
  const receiver = scene.receivers.find(({ id }) => id === offensePlay.passTo)
  if (!quarterback || !receiver || receiver.path.length === 0) return undefined
  const latest = Math.min(take.sack ?? Infinity, Math.max(playDuration(offensePlay), 2.5)) - 0.15
  // After his drop, unless the rush won't allow it.
  const earliest = Math.min(Math.max(0.9, (quarterback.path.at(-1)?.time ?? 0) * 0.8), latest)
  if (earliest < 0.4) return undefined
  let best: (Pass & { score: number }) | undefined
  for (let time = earliest; time <= latest + 0.001; time += 0.1) {
    const { isCatchable, ...pass } = throwTo(scene, take, quarterback, receiver, time)
    if (!isCatchable) continue
    // Open always beats covered. Then a good throw soon, or the most room there is. A back gets
    // time to come out from behind the line.
    const score = pass.space >= OPEN ? 100 + pass.score + Math.min(0, pass.to.y) * 0.3 - (time - earliest) * 0.35 : pass.space
    if (!best || score > best.score) best = { ...pass, score }
  }
  return best && { ...best, isPicked: true, isMissed: best.space < OPEN || undefined }
}

// One throw, and how good it is. Only the hot receiver is thrown to behind the line, or whoever
// the coach picked, and that one can be as far back as a running back stands.
function throwTo({ offensePlay }: Scene, take: Take, quarterback: Player, receiver: Player, time: number) {
  const deepest = receiver.id === offensePlay.passTo ? -Infinity : receiver.id === offensePlay.hotReceiver ? -4.5 : 0
  const from = positionAt(quarterback, time)
  const arrives = time + gap(from, positionAt(receiver, time)) / BALL_SPEED
  const to = positionAt(receiver, arrives)
  const frame = take.frames[Math.min(take.frames.length - 1, Math.round(arrives / STEP))]
  const space = spaceFor(from, to, frame.defense)
  const score = Math.min(space, 5) + Math.min(12, Math.max(0, to.y)) * 0.12
  return { time, arrives, receiver, space, to, score, isCatchable: to.y >= deepest }
}

function ballOf(
  { quarterback, carrier }: Pick<Scene, 'quarterback' | 'carrier'>,
  end: number,
  thrown?: Pass,
): Ball | undefined {
  if (!quarterback) return undefined
  const beside = ({ x, y }: Position) => ({ x: x + 0.75, y: y + 0.55 })
  const handoff = carrier ? handoffTime(carrier, quarterback) : Infinity
  const track: Player['path'] = []
  for (let step = 0; step * STEP <= end + 0.001; step++) {
    const time = step * STEP
    const holder =
      carrier && time >= handoff ? carrier : thrown && time >= thrown.arrives ? thrown.receiver : quarterback
    // A missed one stays where it came down.
    let at = beside(thrown?.isMissed && time >= thrown.arrives ? thrown.to : positionAt(holder, time))
    if (thrown && time > thrown.time && time < thrown.arrives) {
      const from = beside(positionAt(quarterback, thrown.time))
      const to = beside(thrown.to)
      const share = (time - thrown.time) / (thrown.arrives - thrown.time)
      at = { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
    }
    track.push({ ...at, time })
  }
  return { start: { x: track[0].x, y: track[0].y }, path: simplify(track) }
}

const rename = (player: Player): Player => ({ ...player, id: `vs-${player.id}` })

// `taught` is the play whose page this is. It keeps its own ids and details.
export function matchUp(taught: Play, opponent: Play): Matchup {
  const isOffense = taught.category === 'offense'
  const [drawnOffense, defensePlay] = isOffense ? [taught, opponent] : [opponent, taught]
  const { play: offensePlay, taken: optioned } = runOptions(drawnOffense, defensePlay)
  const build = (offensive: Player[], defensive: Player[]): Play => ({
    ...taught,
    fieldWidth: offensePlay.fieldWidth,
    players: isOffense
      ? [...offensive, ...defensive.map(rename)]
      : [...offensive.map(rename), ...defensive],
  })

  // Drawn by hand to stop this play, which beats anything worked out here.
  if (defensePlay.beats === offensePlay.id) {
    const offense = offensePlay.players.filter(({ side }) => side === 'offense')
    const drawn = defensePlay.players.filter(({ side }) => side === 'defense')
    const quarterback = offense.find(({ group }) => group === 'QB')
    const carrier = carrierOf(offensePlay, offense)
    const play = build(stopPlayersAt(offense, defensePlay.stopsAt), drawn)
    return { play, ball: ballOf({ quarterback, carrier }, playDuration(play)), outcome: { type: 'stopped' } }
  }

  const scene = sceneOf(offensePlay, defensePlay)
  const rehearsal = act(scene, undefined, true)
  const thrown = scene.carrier ? undefined
    : offensePlay.passTo ? throwPicked(scene, rehearsal)
    : (followReads(scene, rehearsal) ?? throwHot(scene, rehearsal, 0))
  const take = act(scene, thrown)
  const { offense, defenders } = asPlayed(scene, take)
  return {
    play: build(offense, defenders),
    ball: ballOf(scene, take.end, thrown),
    pass: thrown,
    outcome: outcomeOf(scene, take, thrown),
    optioned,
  }
}

// The throw with nobody on defense, so it can be watched while it's being drawn. Only when the
// coach has said who it goes to.
export function throwAlone(play: Play): Matchup | undefined {
  if (!play.passTo || play.category !== 'offense') return undefined
  const nobody: Play = { id: 'nobody', version: 1, name: 'Nobody', category: 'defense', players: [], teamSize: play.teamSize, fieldWidth: play.fieldWidth }
  const { play: run, ball, pass } = matchUp({ ...play, players: play.players.filter(({ side }) => side === 'offense') }, nobody)
  return pass && { play: run, ball, pass }
}

// Whether this is a run, for the players it's meant to fool.
export function isRun(play: Play): boolean {
  return carrierOf(play, play.players.filter(({ side }) => side === 'offense')) !== undefined
}

export function rehearse(drawnOffense: Play, defensePlay: Play): Rehearsal {
  const { play: offensePlay } = runOptions(drawnOffense, defensePlay)
  const scene = sceneOf(offensePlay, defensePlay)
  const take = act(scene, undefined, true)
  const { offense, defenders } = asPlayed(scene, take)
  const { quarterback, receivers } = scene
  const over = Math.min(take.end, playDuration(offensePlay))
  return {
    play: { ...offensePlay, players: [...offense, ...defenders.map(rename)] },
    receivers: receivers.filter(({ path }) => path.length > 0),
    limit: Math.min(take.sack ?? Infinity, over),
    isSack: take.sack !== undefined && take.sack <= over,
    tryThrow: (receiverId, time) => {
      const receiver = receivers.find(({ id }) => id === receiverId)
      return quarterback && receiver && throwTo(scene, take, quarterback, receiver, time)
    },
    best: followReads(scene, take),
    ballFor: (pass) => ballOf(scene, take.end, pass),
  }
}

// Who covers whom, and where everyone lines up.
function sceneOf(offensePlay: Play, defensePlay: Play): Scene {
  const offense = offensePlay.players.filter(({ side }) => side === 'offense')
  const drawn = defensePlay.players.filter(({ side }) => side === 'defense')
  const stretch = (offensePlay.fieldWidth ?? FIELD_WIDTH) / (defensePlay.fieldWidth ?? FIELD_WIDTH)
  const receivers = offense.filter(
    ({ group, id }) => canBeHot(group, offensePlay.teamSize) && id !== offensePlay.ballCarrier,
  )
  const everyone = offense.filter(({ group }) => canBeHot(group, offensePlay.teamSize) && group !== 'OL')
  const scaled = drawn.map((player) =>
    stretch === 1
      ? player
      : {
          ...player,
          start: { x: player.start.x * stretch, y: player.start.y },
          path: player.path.map((point) => ({ ...point, x: point.x * stretch })),
        },
  )
  const width = offensePlay.fieldWidth ?? FIELD_WIDTH
  // Both sides drawn on one play, so everyone is exactly who and where the coach said.
  const isDrawn = offensePlay.id === defensePlay.id
  const matches = (players: Player[], others: Player[]) => {
    const exact = new Map(
      players.flatMap((player) => {
        const target = isDrawn ? others.find(({ id }) => id === player.takes?.id) : undefined
        return target ? [[player, target] as const] : []
      }),
    )
    return new Map([...exact, ...findMatches(players.filter((player) => !exact.has(player)), others, width)])
  }
  // The coach's matchups first. Whoever is left pairs up by where they stand.
  const inMan = scaled.filter(({ covers }) => covers === 'man')
  const picked = matches(inMan, offense.filter(({ group }) => canBeHot(group, offensePlay.teamSize)))
  const isCovered = new Set(picked.values())
  const assigned = new Map([
    ...picked,
    ...pairUp(inMan.filter((player) => !picked.has(player)), everyone.filter((player) => !isCovered.has(player)), coverCost),
  ])
  const blocked = matches(offense.filter(({ takes }) => takes), scaled)
  const lined = isDrawn ? scaled : lineUp(scaled, defensePlay, assigned, receivers.filter(({ start }) => start.y > -4), width)
  const placed = lined.map(
    (player, i): Player => {
      // In man, he goes with his receiver's motion. In zone he stays, and that's how you can tell.
      const target = assigned.get(scaled[i])
      if (!target?.motion || target.group === 'RB') return player
      const x = Math.min(width, Math.max(0, target.motion.x + player.start.x - target.start.x))
      return { ...player, motion: { x, y: player.start.y, seconds: target.motion.seconds } }
    },
  )
  const targets = new Map(
    placed.flatMap((player, i) => {
      const target = assigned.get(scaled[i])
      return target ? [[player, target] as const] : []
    }),
  )
  return {
    offense,
    defenders: placed,
    offensePlay,
    defensePlay,
    receivers: receivers.filter(({ pathType }) => pathType !== 'block'),
    targets,
    marks: new Map([...blocked].map(([blocker, defender]) => [blocker, placed[scaled.indexOf(defender)]])),
    carrier: carrierOf(offensePlay, offense),
    quarterback: offense.find(({ group }) => group === 'QB'),
  }
}

// Everyone, with the paths they ended up running.
function asPlayed({ offense, defenders, targets, marks, offensePlay, defensePlay }: Scene, take: Take) {
  const moved = (player: Player): Player => {
    const target = targets.get(player)
    // Read from the drawing, not from what happens here.
    // It names who they really have here, or nobody if there's nobody like that.
    const matched = target ?? marks.get(player)
    const takes = player.takes && matched && describe(matched, [...offense, ...defenders], offensePlay.fieldWidth)
    const job = jobOf({ ...player, takes }, player.side === 'offense' ? offensePlay : defensePlay)
    return {
      ...player,
      takes,
      // "Man on F" becomes "Man on H" when that's who lines up there.
      job: target ? job.replace(/^(Man on|Take|Stay with) [A-Z]\b/, `$1 ${target.label}`) : job,
      path: simplify(take.movers.get(player)!.track),
    }
  }
  return { offense: offense.map(moved), defenders: defenders.map(moved) }
}

function outcomeOf({ carrier, quarterback, receivers }: Scene, take: Take, thrown?: Pass): Outcome | undefined {
  if (carrier) {
    const { y } = positionAt(carrier, take.end)
    return { type: 'run', carrier, yards: Math.round(y), tackled: take.tackle !== undefined }
  }
  if (!quarterback || receivers.every(({ path }) => path.length === 0)) return undefined
  if (thrown?.isMissed && thrown.isPicked) return { type: 'covered', picked: thrown.receiver }
  if (thrown?.isMissed) return { type: 'covered', hot: thrown.receiver }
  if (thrown) {
    const { receiver, to, space, isHot, read, isPicked } = thrown
    return { type: 'open', receiver, yards: Math.round(to.y), space: Math.round(space), isHot, read, isPicked }
  }
  return take.sack !== undefined ? { type: 'sack', time: take.sack } : { type: 'covered' }
}

const yards = (n: number) => `${n} yard${n === 1 ? '' : 's'}`

// Yards a run needs to count as a good one.
const GOOD_RUN = 4
export const offenseWins = (outcome: Outcome): boolean =>
  outcome.type === 'open' || (outcome.type === 'run' && outcome.yards >= GOOD_RUN)

// What happened, in a sentence. `offense` and `defense` are the names of the plays.
export function describeOutcome(outcome: Outcome, offense: string, defense: string): string {
  switch (outcome.type) {
    case 'stopped':
      return `${defense} is built to stop ${offense}.`
    case 'covered':
      if (outcome.picked) return `The pass goes to ${outcome.picked.label}, but a defender is right there to knock it down.`
      return outcome.hot ? `The rush is fast, so the ball goes to ${outcome.hot.label} on the hot route, but a defender is right there.` : 'Nobody gets open.'
    case 'sack':
      return `The rush gets to the quarterback in ${outcome.time.toFixed(1)} seconds, before anyone is open.`
    case 'open': {
      const { receiver, yards: depth, space, isHot, read, isPicked } = outcome
      const where = depth < 0 ? 'behind the line' : depth < 1 ? 'at the line' : `${yards(depth)} deep`
      const who = isHot ? `The rush is fast, so the ball goes to the hot route. ${receiver.label}` : read ? `${receiver.label}, the ${ORDINALS[read - 1] ?? 'last'} look,` : receiver.label
      if (isPicked) return `The pass goes to ${receiver.label}, ${where}, with ${space > 5 ? 'nobody within 5 yards' : `${yards(space)} of room`}.`
      return `${who} is open ${where}, with ${space > 5 ? 'nobody within 5 yards' : `${yards(space)} of room`}.`
    }
    case 'run': {
      const { carrier, yards: gain, tackled } = outcome
      if (!tackled) return `${carrier.label} runs ${yards(gain)} and nobody gets there in time.`
      if (gain < 0) return `${carrier.label} is caught ${yards(-gain)} behind the line.`
      return gain === 0 ? `${carrier.label} is stopped at the line.` : `${carrier.label} gets ${yards(gain)} before the first tackle.`
    }
  }
}
