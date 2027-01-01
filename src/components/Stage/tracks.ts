import { clamp } from '../../engine/blend'
import { ROUND, paceOf } from '../../engine/glide'
import { holdAt, techniquesOf } from '../../engine/line'
import type { Ball, Pass } from '../../engine/matchup'
import { playDuration, playStart, positionAt } from '../../engine/motion'
import type { Play, Player, Position } from '../../types/play'

// Works out how everyone moves through a whole play before any of it is drawn. Knowing what
// comes next is what lets a player lean into a cut early and put a foot down where it stays.

const DT = 1 / 60
// Seconds of slowing down, or falling down, after the play ends.
export const TAIL = 1.8
// This close to whoever has the ball when the play ends, in yards, and it's a tackle.
const TACKLE = 1.3
// Yards per second. Faster than this in coverage, he turns around and runs.
const TURN_AND_RUN = 5.2

// Who has it behind the line at any moment.
export const heldBy = ({ tosses, quarterback }: Pick<Tracks, 'tosses' | 'quarterback'>, time: number) =>
  tosses?.findLast((one) => one.how !== 'fake' && time >= one.arrives)?.to ?? quarterback

export type Track = {
  player: Player
  x: Float32Array
  y: Float32Array
  vx: Float32Array
  vy: Float32Array
  ax: Float32Array
  ay: Float32Array
  // How fast he's going, how much of that is backward, and how hard he's pushing. Smoother
  // than the real numbers, so turning around on the spot doesn't switch poses in a blink.
  pace: Float32Array
  back: Float32Array
  force: Float32Array
  // Which way he faces, in radians clockwise from downfield. Never jumps from 360 to 0.
  yaw: Float32Array
  // Steps taken so far. A foot is on the ground at every whole number.
  steps: Float32Array
  // How locked up he is in a block, and his arm going over the top.
  grip: Float32Array
  swim: Float32Array
}

export type Toss = { from: number; to: number; how: 'hand' | 'pitch' | 'fake'; time: number; arrives: number }

export type Tracks = {
  begin: number
  // When the play is over. The tail comes after.
  end: number
  list: Track[]
  // Gets the snap.
  quarterback?: number
  // Throws it, if anyone does. Usually the quarterback, unless it's handed to someone who throws.
  passer?: number
  snapper?: number
  // Every time it changes hands behind the line, or looks like it does. Left out when all that
  // happens is a plain handoff.
  tosses?: Toss[]
  // The throw, and who it's for.
  pass?: { thrown: number; caught: number; to: Position; receiver: number; isMissed: boolean; kick?: Pass['kick'] }
  // Who runs with it, and from when.
  runner?: { index: number; from: number }
  tackle?: { down: number; by: number }
}

const indexAt = (begin: number, time: number, length: number) => clamp((time - begin) / DT, 0, length - 1.001)

// A value between two samples.
export function read(values: Float32Array, begin: number, time: number): number {
  const at = indexAt(begin, time, values.length)
  const i = Math.floor(at)
  return values[i] + (values[i + 1] - values[i]) * (at - i)
}

// When he had taken this many steps.
export function timeOfStep({ steps }: Track, begin: number, step: number): number {
  let low = 0
  let high = steps.length - 1
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (steps[middle] < step) low = middle
    else high = middle
  }
  const span = steps[high] - steps[low]
  return begin + (low + (span > 1e-6 ? clamp((step - steps[low]) / span) : 0)) * DT
}

function smooth(values: Float32Array, seconds: number): Float32Array {
  const reach = Math.ceil((seconds * 2.6) / DT)
  const weights = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-0.5 * (((i - reach) * DT) / seconds) ** 2))
  const total = weights.reduce((sum, weight) => sum + weight)
  return values.map((_, i) => {
    let sum = 0
    for (let k = 0; k <= reach * 2; k++) sum += weights[k] * values[clamp(i + k - reach, 0, values.length - 1)]
    return sum / total
  })
}

const slopeOf = (values: Float32Array) =>
  values.map((_, i) => (values[Math.min(values.length - 1, i + 1)] - values[Math.max(0, i - 1)]) / (2 * DT))

// Who has the ball once it's handed off or tossed. Its path runs just beside whoever that is.
function runnerOf(players: Player[], ball: Ball, passer: number, end: number): Tracks['runner'] {
  const holderAt = (time: number) => {
    const at = positionAt(ball, time)
    let best = { index: passer, away: Infinity }
    players.forEach((player, index) => {
      if (player.side !== 'offense') return
      const { x, y } = positionAt(player, time)
      const away = Math.hypot(x + 0.75 - at.x, y + 0.55 - at.y)
      // They're side by side at the handoff, so it has to be clear.
      if (away < best.away - 0.05) best = { index, away }
    })
    return best.index
  }
  const index = holderAt(end)
  if (index === passer) return undefined
  let from = end
  while (from > 0 && holderAt(from - 0.05) === index) from -= 0.05
  return { index, from }
}

export function tracksOf(play: Play, ball?: Ball, thrown?: Pass): Tracks {
  const { players, fieldWidth = 53.3 } = play
  const begin = playStart(play)
  const end = playDuration(play)
  const count = Math.ceil((end + TAIL - begin) / DT) + 1
  const times = Array.from({ length: count }, (_, i) => begin + i * DT)
  const find = (test: (player: Player) => boolean) => {
    const index = players.findIndex(test)
    return index < 0 ? undefined : index
  }
  const quarterback = find(({ group, side }) => group === 'QB' && side === 'offense')
  const tosses = ball?.moves?.flatMap((move): Toss[] => {
    const [from, to] = [find(({ id }) => id === move.from), find(({ id }) => id === move.to)]
    return from === undefined || to === undefined ? [] : [{ ...move, from, to }]
  })
  const last = tosses?.findLast(({ how }) => how !== 'fake')
  // On a kick, that's the kicker. Nobody throws anything.
  const passer = thrown?.kick ? find(({ id }) => id === play.kick?.by) : thrown && last ? last.to : quarterback
  const line = players.filter(({ group, side }) => group === 'OL' && side === 'offense')
  const middle = [...line].sort((a, b) => Math.abs(a.start.x - fieldWidth / 2) - Math.abs(b.start.x - fieldWidth / 2)).at(0)
  // Whoever ends up with it. A defender who picks it off catches it like a receiver would.
  const taker = thrown?.taker && find(({ id }) => id === thrown.taker!.id)
  const receiver = taker ?? (thrown && find(({ id }) => id === thrown.receiver.id || id === `vs-${thrown.receiver.id}`))
  const pass = thrown && receiver !== undefined
    ? { thrown: thrown.time, caught: thrown.arrives, to: thrown.to, receiver: thrown.kick && thrown.isMissed ? -1 : receiver, isMissed: (thrown.isMissed ?? false) && taker === undefined, kick: thrown.kick }
    : undefined
  const runner = pass
    ? pass.isMissed ? undefined : { index: pass.receiver, from: pass.caught }
    : last ? { index: last.to, from: last.arrives }
    // Nothing but fakes, so the quarterback still has it.
    : ball && passer !== undefined && !tosses?.length ? runnerOf(players, ball, passer, end) : undefined

  // The push and pull of a block moves both men a little.
  const techniques = techniquesOf(play, false)
  const holds = players.map((player) => {
    const isFighter = player.group === 'OL' || player.group === 'DL' || player.side === 'defense' || player.pathType === 'block'
    return times.map((time) => (isFighter && time > 0 ? holdAt(player, players, Math.min(time, end), techniques.get(player.id)) : undefined))
  })
  const list = players.map((player, i): Track => {
    const x = new Float32Array(count)
    const y = new Float32Array(count)
    let [vx, vy] = [0, 0]
    times.forEach((time, k) => {
      if (time <= end) {
        const at = positionAt(player, paceOf(player, time, end))
        const push = holds[i][k]?.push
        x[k] = at.x + (push?.x ?? 0)
        y[k] = at.y + (push?.y ?? 0)
        const back = Math.max(0, k - 6)
        if (k > back) [vx, vy] = [(x[k] - x[back]) / ((k - back) * DT), (y[k] - y[back]) / ((k - back) * DT)]
        return
      }
      // Still moving when it ended, so he slows down instead of freezing.
      vx *= 0.955
      vy *= 0.955
      x[k] = x[k - 1] + vx * DT
      y[k] = y[k - 1] + vy * DT
    })
    const [sx, sy] = [smooth(x, ROUND), smooth(y, ROUND)]
    const [svx, svy] = [slopeOf(sx), slopeOf(sy)]
    return {
      player, x: sx, y: sy, vx: svx, vy: svy, ax: smooth(slopeOf(svx), 0.045), ay: smooth(slopeOf(svy), 0.045),
      pace: smooth(svx.map((_, k) => Math.hypot(svx[k], svy[k])), 0.1), back: new Float32Array(count), force: new Float32Array(count),
      yaw: new Float32Array(count), steps: new Float32Array(count),
      grip: smooth(Float32Array.from(holds[i], (hold) => hold?.grip ?? 0), 0.09),
      swim: smooth(Float32Array.from(holds[i], (hold) => hold?.swim ?? 0), 0.06),
    }
  })

  // Who has it at any moment while it's changing hands.
  const holderOf = (time: number) => heldBy({ tosses, quarterback }, time)
  const isCarrying = (i: number, time: number) => (runner?.index === i && time > runner.from) || (tosses !== undefined && i !== quarterback && time > 0 && time < (pass?.thrown ?? Infinity) - 0.6 && holderOf(time) === i)
  list.forEach((me, i) => {
    const { player } = me
    const isOffense = player.side === 'offense'
    const straight = isOffense ? 0 : Math.PI
    let yaw = straight
    let turn = 0
    let steps = 0
    times.forEach((time, k) => {
      const speed = Math.hypot(me.vx[k], me.vy[k])
      const heading = Math.atan2(me.vx[k], me.vy[k])
      const toward = (at: Position) => Math.atan2(at.x - me.x[k], at.y - me.y[k])
      const spotOf = (index: number) => ({ x: list[index].x[k], y: list[index].y[k] })
      const eyes = holderOf(time)
      const backfield = eyes === undefined ? { x: fieldWidth / 2, y: -4 } : spotOf(eyes)
      // Whoever he's giving it to, or getting it from.
      const trade = tosses?.find((one) => (one.from === i || (one.to === i && one.how === 'pitch')) && time > one.time - 0.25 && time < one.arrives + 0.15)
      const hold = holds[i][k]
      const isLoose = runner !== undefined && time > runner.from + 0.2
      let want: number
      if (time < 0) want = speed > 0.9 ? heading : straight
      else if (hold && me.grip[k] > 0.3 && !isCarrying(i, time)) want = (hold.angle * Math.PI) / 180
      else if (trade && speed < 5) want = toward(spotOf(trade.from === i ? trade.to : trade.from))
      else if ((i === passer || i === quarterback) && !isCarrying(i, time)) {
        if (i === passer && pass && time > pass.thrown - 0.6 && time < pass.thrown + 0.7) want = toward(pass.to)
        else if (runner && !tosses && !pass && Math.abs(time - runner.from) < 0.25) want = toward(spotOf(runner.index))
        // Dropping back, he looks downfield. Rolling out, he turns and runs.
        else want = speed > 3.2 && !(me.vy[k] < 0 && Math.abs(me.vx[k]) < Math.abs(me.vy[k]) * 2) ? heading * 0.75 : 0
      } else if (isOffense) {
        const backsUp = player.group === 'OL' && me.vy[k] < 0 && Math.abs(me.vx[k]) < Math.abs(me.vy[k]) * 2
        if (backsUp) want = 0
        else if (speed > 0.9) want = heading
        else want = isLoose && runner.index !== i ? toward(spotOf(runner.index)) : yaw
      } else if (pass ? time > pass.thrown + 0.25 : isLoose) {
        const target = pass && (time < pass.caught || !runner) ? pass.to : spotOf(runner!.index)
        want = speed > 1.5 ? heading : toward(target)
      } else if (player.group === 'DL') want = toward(backfield)
      // Coverage backs up with his eyes on the ball, and turns to run when he has to.
      else want = speed > TURN_AND_RUN ? heading : toward(backfield)
      const off = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw))
      // Turns like something with weight: slow to start, and no overshoot.
      turn = clamp(turn + (off * 170 - turn * 24) * DT, -13, 13)
      yaw += turn * DT
      me.yaw[k] = yaw
      steps += Math.max(speed / (0.5 + 0.19 * speed), me.grip[k] * 4.4) * DT
      me.steps[k] = steps
    })
    me.back = smooth(me.yaw.map((way, k) => -(Math.sin(way) * me.vx[k] + Math.cos(way) * me.vy[k])), 0.09)
    me.force = smooth(me.ax.map((_, k) => Math.hypot(me.ax[k], me.ay[k])), 0.07)
  })

  // Only with the ball drawn is there something to tackle.
  const down = runner?.index ?? (pass ? undefined : passer)
  let tackle: Tracks['tackle']
  if (ball && down !== undefined && end > 0.5) {
    const last = Math.floor(indexAt(begin, end, count))
    const he = list[down]
    let best = TACKLE
    list.forEach(({ player, x, y, grip }, by) => {
      const away = Math.hypot(x[last] - he.x[last], y[last] - he.y[last])
      if (player.side === he.player.side || grip[last] > 0.5 || away >= best) return
      best = away
      tackle = { down, by }
    })
  }
  return { begin, end, list, quarterback, passer, tosses: tosses?.length ? tosses : undefined, snapper: middle && players.indexOf(middle), pass, runner, tackle }
}
