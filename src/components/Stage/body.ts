import * as THREE from 'three'
import type { Position } from '../../types/play'
import { clamp, mix, ramp } from '../../engine/blend'
import { TAIL, read, timeOfStep, type Track, type Tracks } from './tracks'

// How a stick figure holds himself at any moment, in yards. Feet stay where they land, the
// body leans into speed and cuts, and the chest and head follow a little late.

type V = THREE.Vector3
type Key = [time: number, right: number, ahead: number, up: number]

export const J = {
  pelvis: 0, mid: 1, neck: 2, head: 3, shoulderL: 4, shoulderR: 5, elbowL: 6, elbowR: 7, handL: 8, handR: 9,
  hipL: 10, hipR: 11, kneeL: 12, kneeR: 13, ankleL: 14, ankleR: 15, toeL: 16, toeR: 17,
} as const
export const JOINTS = 18

const THIGH = 0.52
const SHIN = 0.5
const UPPER_ARM = 0.36
const FOREARM = 0.35
const UP = new THREE.Vector3(0, 1, 0)
// Seconds for the ball to get back to a quarterback in the shotgun.
const SNAP = 0.3
// Every joint is the middle of a few moments this far apart, so nothing ever snaps.
const BLUR = 0.022
// Arms, chest and head get two more moments. They're loose, and nothing holds them to the ground.
const LEGS = new Set<number>([14, 15, 16, 17])
const FALL_STEP = 1 / 60
const GRAVITY = 10.7

const vector = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

// How heavy he's drawn. Linemen are wide, and receivers are thin.
export function bulkOf({ player: { group } }: Track): number {
  if (group === 'OL' || group === 'DL') return 1.34
  return group === 'LB' || group === 'TE' ? 1.14 : 0.98
}

// Never more than `most`, and it slows down on the way there instead of hitting a wall.
const easeTo = (n: number, most: number, from: number) => (n <= from ? n : most - (most - from) * Math.exp((from - n) / (most - from)))

// The knee or elbow between two ends. Pulls `to` closer if it's out of reach. A leg that went
// all the way straight would snap at the knee, so it never quite does.
function hinge(from: V, to: V, a: number, b: number, pole: V): V {
  const line = to.clone().sub(from)
  let long = line.length()
  const most = (a + b) * 0.998
  const least = Math.abs(a - b) + 0.12
  if (long < 1e-4) line.set(0, -1, 0)
  line.normalize()
  const near = Math.max(least, easeTo(long, most, most * 0.93))
  if (near !== long) {
    long = near
    to.copy(from).addScaledVector(line, long)
  }
  const along = (a * a - b * b + long * long) / (2 * long)
  const out = pole.clone().addScaledVector(line, -pole.dot(line))
  if (out.lengthSq() < 1e-6) out.copy(UP)
  return from.clone().addScaledVector(line, along).addScaledVector(out.normalize(), Math.sqrt(Math.max(0, a * a - along * along)))
}

// Between keyframes, with no corners.
function keyed(keys: Key[], time: number): [number, number, number] {
  const next = keys.findIndex(([at]) => at > time)
  if (next === 0) return [keys[0][1], keys[0][2], keys[0][3]]
  if (next < 0) {
    const [, right, ahead, up] = keys[keys.length - 1]
    return [right, ahead, up]
  }
  const [p0, p1, p2, p3] = [keys[Math.max(0, next - 2)], keys[next - 1], keys[next], keys[Math.min(keys.length - 1, next + 1)]]
  const span = p2[0] - p1[0]
  const s = (time - p1[0]) / span
  const value = (c: 1 | 2 | 3) => {
    const slopeIn = ((p2[c] - p0[c]) / (p2[0] - p0[0])) * span
    const slopeOut = ((p3[c] - p1[c]) / (p3[0] - p1[0])) * span
    return (2 * s ** 3 - 3 * s * s + 1) * p1[c] + (s ** 3 - 2 * s * s + s) * slopeIn + (3 * s * s - 2 * s ** 3) * p2[c] + (s ** 3 - s * s) * slopeOut
  }
  return [value(1), value(2), value(3)]
}

// A right-handed throw, measured from the neck around the moment the ball leaves his hand.
const THROW: Key[] = [
  [-0.6, 0.08, 0.3, -0.2], [-0.4, 0.26, 0.14, -0.06], [-0.2, 0.52, -0.3, 0.12], [-0.1, 0.5, -0.24, 0.32],
  [0, 0.26, 0.34, 0.5], [0.09, 0, 0.58, 0.12], [0.22, -0.28, 0.36, -0.34], [0.42, -0.16, 0.26, -0.46], [0.75, 0.2, 0.18, -0.5],
]
// The other arm points at the target, then pulls in.
const POINT: Key[] = [
  [-0.6, -0.06, 0.3, -0.2], [-0.38, -0.2, 0.42, -0.06], [-0.18, -0.3, 0.6, 0.12], [-0.02, -0.34, 0.3, -0.12],
  [0.12, -0.36, -0.02, -0.26], [0.4, -0.34, 0.02, -0.42], [0.75, -0.26, 0.12, -0.5],
]
// The swing of a kicking leg, in radians from straight down.
const LEG: Key[] = [[-0.42, -0.2, 0, 0], [-0.2, -1.1, 0, 0], [0, 0.35, 0, 0], [0.16, 1.55, 0, 0], [0.34, 1.3, 0, 0], [0.7, 0, 0, 0]]
// How far the shoulders turn, in radians, with the right one back.
const TWIST: Key[] = [[-0.6, 0, 0, 0], [-0.22, 1.05, 0, 0], [-0.1, 0.8, 0, 0], [0.04, -0.55, 0, 0], [0.22, -0.8, 0, 0], [0.75, 0, 0, 0]]

export type Frame = { people: V[][]; ball: V; aim: V; spin: number; isFlying: boolean }
export type Bodies = ReturnType<typeof bodiesOf>

export function bodiesOf(tracks: Tracks, fieldWidth: number) {
  const { begin, end, list, quarterback, passer, tosses, snapper, pass, runner, tackle } = tracks
  const at = (values: Float32Array, time: number) => read(values, begin, time)
  // When it moves to his throwing hand. Not before he has it.
  const loads = pass ? Math.max(pass.thrown - 0.42, tosses?.at(-1)?.arrives ?? 0) : Infinity
  const spot = ({ x, y }: Position, up = 0) => vector(x - fieldWidth / 2, up, -y)
  const place = ({ x, y }: Track, time: number, up = 0) => spot({ x: at(x, time), y: at(y, time) }, up)
  const speedOf = ({ pace }: Track, time: number) => at(pace, time)
  const facing = (yaw: number) => vector(Math.sin(yaw), 0, -Math.cos(yaw))
  const across = (yaw: number) => vector(Math.cos(yaw), 0, Math.sin(yaw))
  const isLine = ({ player: { group } }: Track) => group === 'OL' || group === 'DL'

  function leanOf(me: Track, time: number): V {
    const [vx, vy] = [at(me.vx, time), at(me.vy, time)]
    const speed = Math.hypot(vx, vy)
    const ahead = facing(at(me.yaw, time))
    // Backing up, he still leans over his toes.
    const backward = ramp(at(me.back, time), 0.2, 1.8)
    const out = vector(at(me.ax, time) * 0.04, 0, -at(me.ay, time) * 0.04).addScaledVector(ahead, 0.3 * backward)
    if (speed > 0.01) out.add(vector(vx, 0, -vy).multiplyScalar(0.042 * (1 - backward)))
    return out.clampLength(0, 0.78)
  }

  // Where a foot comes down for a step. On a cut it lands outside and pushes off.
  function footprint(me: Track, foot: number, step: number, time: number): V {
    if (step > me.steps[me.steps.length - 1]) return place(me, end + TAIL)
    const when = step <= 0 ? Math.min(time, timeOfStep(me, begin, 0.001)) : timeOfStep(me, begin, step)
    const wide = (foot ? 1 : -1) * mix(0.2, 0.1, ramp(speedOf(me, when), 1, 5)) * bulkOf(me)
    const push = vector(at(me.ax, when), 0, -at(me.ay, when)).multiplyScalar(-0.028).clampLength(0, 0.48)
    return place(me, when).addScaledVector(across(at(me.yaw, when)), wide).add(push)
  }

  function posed(index: number, time: number, ballAt?: V): V[] {
    const me = list[index]
    const { group, side } = me.player
    const isOffense = side === 'offense'
    const bulk = bulkOf(me)
    const lineman = isLine(me)
    const isKicker = pass?.kick !== undefined && index === passer
    const isPasser = index === passer && !isKicker
    const isQuarterback = index === quarterback
    const isLinebacker = group === 'LB'
    const isReceiver = isOffense && !lineman && !isQuarterback
    const yaw = at(me.yaw, time)
    const [ahead, right] = [facing(yaw), across(yaw)]
    const speed = speedOf(me, time)
    const run = ramp(speed, 0.4, 3)
    const sprint = ramp(speed, 2.5, 7)
    const steps = at(me.steps, time)
    const backward = ramp(at(me.back, time), 0.2, 1.8)
    const grip = at(me.grip, time)
    const going = ramp(time, 0, 0.28)
    const down = lineman ? (1 - going) * (1 - run) : 0
    const ready = (lineman ? 0 : isQuarterback ? 0.35 : isLinebacker || !isOffense ? 1 : 0.7) * (1 - run)
    const force = at(me.force, time)
    const seed = index * 0.618
    const breath = Math.sin(time * 2.6 + seed * 9)
    const throwing = isPasser && pass ? ramp(time, pass.thrown - 0.6, pass.thrown - 0.4) * (1 - ramp(time, pass.thrown + 0.5, pass.thrown + 0.8)) : 0
    const follow = isPasser && pass ? ramp(time, pass.thrown - 0.08, pass.thrown + 0.15) * (1 - ramp(time, pass.thrown + 0.3, pass.thrown + 0.7)) : 0
    const twist = isPasser && pass ? keyed(TWIST, time - pass.thrown)[0] : 0
    // After the throw his back leg comes through, and he stands up to watch it.
    const watching = isPasser && pass ? ramp(time, pass.thrown + 0.02, pass.thrown + 0.4) : 0
    // Nobody stands still on a live play. They bounce from foot to foot until it's time to go.
    const lively = lineman ? 0 : ramp(time, 0.05, 0.4) * (1 - ramp(time, end, end + 0.4)) * (1 - run) * (1 - grip) * (1 - throwing) * (1 - watching)
    const patter = time * 3.1 + seed

    const root = place(me, time)
    const sink = down * 0.36 + ready * 0.13 + grip * 0.1 + 0.2 * Math.tanh(force * 0.05) * run + 0.12 * backward + run * 0.05
    const pelvis = root.clone().setY(1 - sink - Math.cos(2 * Math.PI * steps) * mix(0.035, 0.065, sprint) * run + breath * 0.006 + lively * 0.02 * Math.cos(4 * Math.PI * patter) + (watching * 0.08 + throwing * 0.06) * (1 - run))
    pelvis.addScaledVector(ahead, -down * 0.2 - ready * 0.06 - grip * 0.12)
    // His weight goes over whichever foot is down. Standing, it drifts from one to the other.
    const over = -Math.cos(Math.PI * steps) * run * mix(0.06, 0.03, sprint) + Math.sin(time * 1.3 + seed * 7) * 0.02 * (1 - run) * (1 - down) + lively * 0.045 * Math.sin(2 * Math.PI * patter)
    pelvis.addScaledVector(right, over)

    // The spine, one piece after the other, each a moment later than the last.
    const hunch = down * 1.25 + ready * 0.36 + grip * 0.42
    const bent = (late: number, share: number, extra: number) =>
      UP.clone().addScaledVector(leanOf(me, time - late), share).addScaledVector(ahead, extra).normalize()
    const mid = pelvis.clone().addScaledVector(bent(0, 0.8, hunch * 0.85 + follow * 0.25 - throwing * 0.08), 0.31)
    const neck = mid.clone().addScaledVector(bent(0.045, 1.15, hunch * 1.1 + follow * 0.5 - throwing * 0.12), 0.33)
    const head = neck.clone().addScaledVector(bent(0.1, 0.55, hunch * 0.35 + follow * 0.2), 0.34)

    // Shoulders turn against the hips.
    const swing = -Math.sin(Math.PI * steps) * run * (1 - 0.5 * backward)
    // The chest starts a turn, and the hips come after it.
    const chest = at(me.yaw, time + 0.07 * (1 - grip))
    const shoulders = across(chest - swing * 0.5 + twist).addScaledVector(UP, -swing * 0.08)
    const hips = across(yaw + swing * 0.24 + twist * 0.35).addScaledVector(UP, over * 1.6)
    const wide = 0.2 * (0.6 + bulk * 0.4)
    const top = neck.clone().addScaledVector(UP, -0.05)
    const joints = [-1, 1].map((sign) => top.clone().addScaledVector(shoulders, sign * wide))
    const sockets = [-1, 1].map((sign) => pelvis.clone().addScaledVector(hips, sign * 0.1 * bulk))

    // Each foot stays where it lands until it's time for the next step.
    const planted = mix(0.6, 0.25, sprint)
    // He pushes out of his stance over the first half step.
    const still = (1 - ramp(speed, 0.25, 1.5) * ramp(steps, 0, 0.55)) * (1 - 0.45 * grip)
    const feet = [0, 1].map((foot) => {
      const sign = foot ? 1 : -1
      const step = 2 * Math.round((steps - foot) / 2) + foot
      const since = steps - step
      let to: V
      let lift: number
      let point: number
      if (Math.abs(since) <= planted) {
        to = footprint(me, foot, step, time)
        const heel = ramp(since, planted * 0.25, planted)
        lift = heel * 0.13 * run
        point = (heel * 0.8 - ramp(-since, planted * 0.6, planted) * 0.35) * run
      } else {
        const from = since > 0 ? step : step - 2
        const share = clamp((steps - from - planted) / (2 - 2 * planted))
        to = footprint(me, foot, from, time).lerp(footprint(me, foot, from + 2, time), share * share * (3 - 2 * share))
        lift = Math.sin(Math.PI * share ** 0.8) ** 1.35 * mix(0.14, 0.6 - 0.4 * backward, sprint) + (1 - share) * 0.13 * run
        // From up on the toes at push-off to toes up for the landing.
        point = (mix(0.8, -0.35, share * share * (3 - 2 * share)) + Math.sin(Math.PI * share ** 0.7) ** 2 * 0.75) * run
      }
      const width = lineman || isLinebacker ? 0.27 : isQuarterback ? 0.23 : isReceiver ? 0.16 : 0.23
      let stagger = 0
      if (isPasser && pass) {
        // The front foot steps into the throw, and the back one comes along.
        stagger = (sign * -0.24 + (foot ? ramp(time, pass.thrown, pass.thrown + 0.2) * 0.25 : ramp(time, pass.thrown - 0.26, pass.thrown - 0.06) * 0.3)) * throwing
        stagger = mix(stagger, foot ? 0.26 : -0.08, watching)
      } else if (isReceiver) stagger = (foot ? -0.36 : 0.26) * (1 - ramp(time, 0.2, 0.6))
      else if (lineman) stagger = foot ? -0.2 : 0.06
      to.lerp(root.clone().addScaledVector(right, sign * width).addScaledVector(ahead, stagger), still)
      // Never further than a long stride from the body.
      to.sub(root).setY(0)
      const reach = to.length()
      if (reach > 1e-4) to.multiplyScalar(easeTo(reach, 0.88, 0.6) / reach)
      to.add(root)
      // Blocking, his feet never stop.
      const chop = grip * Math.max(0, Math.sin(Math.PI * steps + foot * Math.PI)) * 0.12
      const stride = isPasser && pass && !foot ? Math.sin(Math.PI * clamp((time - pass.thrown + 0.26) / 0.2)) * 0.13 : 0
      // The back foot swings through after the ball is gone.
      const through = isPasser && pass && foot ? Math.sin(Math.PI * clamp((time - pass.thrown - 0.02) / 0.38)) * 0.2 : 0
      // A kicking leg goes back, down through the ball, and up as high as his chest.
      if (isKicker && foot) {
        const since = time - pass.thrown
        const angle = keyed(LEG, since)[0]
        const out = sockets[foot].clone().addScaledVector(ahead, Math.sin(angle) * 0.92).addScaledVector(UP, -Math.cos(angle) * 0.92)
        const share = ramp(since, -0.42, -0.24) * (1 - ramp(since, 0.42, 0.7))
        if (share > 0) return { to: to.setY(0.07).lerp(out.setY(Math.max(0.09, out.y)), share), point: mix(0, -0.5, share) }
      }
      const hop = lively * Math.max(0, Math.sin(2 * Math.PI * (patter + foot * 0.5))) * 0.085
      to.y = 0.07 + lift * (1 - still) + chop + stride + through + hop
      return { to, point: point * (1 - still) + (isReceiver && foot ? 0.5 * still * (1 - run) : 0) }
    })
    const knees = sockets.map((socket, foot) => {
      const out = (foot ? 1 : -1) * (0.12 + 0.2 * grip + 0.25 * down + 0.12 * ready + 0.14 * watching)
      return hinge(socket, feet[foot].to, THIGH, SHIN, ahead.clone().addScaledVector(right, out).addScaledVector(UP, 0.25))
    })
    const toes = feet.map(({ to, point }) => {
      const toe = to.clone().addScaledVector(ahead, Math.cos(point) * 0.2).addScaledVector(UP, -Math.sin(point) * 0.2)
      return toe.setY(Math.max(0.045, toe.y))
    })

    const from = (base: V, r: number, f: number, u: number) =>
      base.clone().addScaledVector(right, r).addScaledVector(ahead, f).addScaledVector(UP, u)
    const isRunner = runner?.index === index
    const tuck = isRunner ? ramp(time, runner.from + 0.06, runner.from + 0.34) : 0
    const isCatching = pass?.receiver === index
    const arms = joints.map((shoulder, i) => {
      const sign = i ? 1 : -1
      const pump = i ? swing : -swing
      const angle = pump * 1.32 - 0.14
      // The forearm whips through a moment after the upper arm.
      const late = (i ? -1 : 1) * Math.sin(Math.PI * (steps - 0.16)) * run * (1 - 0.5 * backward)
      const fold = late * 1.15 - 0.12 + mix(1.2, 1.7, sprint) - pump * 0.3
      const running = from(
        shoulder, sign * (0.07 * UPPER_ARM - 0.3 * FOREARM),
        Math.sin(angle) * UPPER_ARM + Math.sin(fold) * FOREARM, -Math.cos(angle) * UPPER_ARM - Math.cos(fold) * FOREARM,
      )
      const hand = from(shoulder, sign * 0.08, 0.1 + ready * 0.24, -0.62 + ready * 0.16 + breath * 0.01).lerp(running, run)
      // One hand on the grass, and the other on his knee.
      if (down > 0) hand.lerp(i ? from(root, 0.12, 0.52, 0.07) : from(knees[0], 0.02, 0.05, 0.1), down)
      if (group === 'OL') hand.lerp(from(neck, sign * 0.24, 0.46, -0.16), going * (1 - grip) * (1 - run))
      if (grip > 0.01) {
        // Hands on his chest, fighting for a better hold.
        const fight = Math.sin(time * 8 + seed * 15 + i * 2.4) * 0.09
        hand.lerp(from(root, sign * (isOffense ? 0.12 : 0.26), 1.2, 1.08 + fight + (isOffense ? -0.03 : 0.09)), grip)
        const swim = i ? at(me.swim, time) : 0
        if (swim > 0.01) hand.lerp(from(shoulder, -0.05, 0.4, 0.55), swim)
      }
      if (tosses) handle(index, i, time, hand, from, neck, shoulder)
      if (isPasser && !tosses) {
        const until = pass ? pass.thrown - 0.62 : runner ? runner.from : end + TAIL + 1
        const waiting = ramp(time, -0.7, -0.4) * (1 - ramp(time, until, until + 0.12))
        hand.lerp(from(neck, sign * 0.07, 0.4, -0.3), waiting)
      }
      if (isPasser) {
        if (throwing > 0 && pass) {
          const [r, f, u] = keyed(i ? THROW : POINT, time - pass.thrown)
          // Turned with the shoulders, which is where the whip comes from.
          const turned = yaw + twist * 0.55
          hand.lerp(neck.clone().addScaledVector(across(turned), r).addScaledVector(facing(turned), f).addScaledVector(UP, u), throwing)
        }
        if (runner && !pass && !tosses) {
          // Puts it in the runner's belly, or tosses it if he's too far away.
          const give = ramp(time, runner.from - 0.22, runner.from) * (1 - ramp(time, runner.from + 0.1, runner.from + 0.35))
          hand.lerp(place(list[runner.index], time, 1), give * (i ? 1 : 0.4))
        }
        // He likes what he sees.
        if (runner && pass) hand.lerp(from(shoulder, sign * 0.24, 0.05, 0.62 + Math.sin(time * 9 + i) * 0.03), ramp(time, runner.from + 0.55, runner.from + 0.85))
      }
      if (index === snapper && i) hand.lerp(from(root, 0, -0.25, 0.55), ramp(time, 0, 0.07) * (1 - ramp(time, 0.12, 0.3)))
      if (pass?.receiver === index && ballAt) {
        const reach = ramp(time, pass.caught - 0.5, pass.caught - 0.06) * (1 - (pass.isMissed ? ramp(time, pass.caught + 0.05, pass.caught + 0.35) : tuck))
        hand.lerp(ballAt.clone().addScaledVector(right, sign * 0.09), reach)
      } else if (isRunner && !tosses) {
        // Arms open, one over the other, for the handoff.
        const pocket = ramp(time, runner.from - 0.28, runner.from - 0.06) * (1 - tuck)
        hand.lerp(from(neck, sign * 0.1, 0.34, i ? -0.5 : -0.2), pocket)
      }
      if (i) hand.lerp(from(shoulder, -0.12, 0.24, -0.27), tuck)
      if (tackle?.by === index) hand.lerp(from(place(list[tackle.down], time, 0.95), sign * 0.16, 0, 0), ramp(time, end - 0.3, end - 0.02))
      const pole = ahead.clone().multiplyScalar(-0.75).addScaledVector(right, sign * (0.35 + grip * 0.5 + throwing * 0.6)).addScaledVector(UP, i ? mix(-0.45, 0.15, throwing) : -0.45)
      // Reaching up and ahead, elbows point down and out, so they never flip over.
      if (isCatching) pole.lerp(right.clone().multiplyScalar(sign * 0.9).addScaledVector(UP, -0.6), ramp(time, pass!.caught - 0.75, pass!.caught - 0.45) * (1 - tuck))
      return { elbow: hinge(shoulder, hand, UPPER_ARM, FOREARM, pole), hand }
    })
    return [
      pelvis, mid, neck, head, joints[0], joints[1], arms[0].elbow, arms[1].elbow, arms[0].hand, arms[1].hand,
      sockets[0], sockets[1], knees[0], knees[1], feet[0].to, feet[1].to, toes[0], toes[1],
    ]
  }

  // Hands while the ball is moving around behind the line: held out to give, open to take, and
  // tucked away while he runs with it.
  function handle(index: number, i: number, time: number, hand: V, from: (base: V, r: number, f: number, u: number) => V, neck: V, shoulder: V) {
    const sign = i ? 1 : -1
    const never = end + TAIL + 9
    const starts = index === quarterback ? -0.7 : undefined
    const gets = tosses!.filter((one) => one.to === index && one.how !== 'fake')
    for (const since of [starts, ...gets.map(({ arrives }) => arrives)]) {
      if (since === undefined) continue
      const gone = Math.min(
        tosses!.find((one) => one.from === index && one.how !== 'fake' && one.time > since)?.time ?? never,
        pass && index === passer ? pass.thrown - 0.62 : never,
      )
      const has = ramp(time, since, since + 0.24) * (1 - ramp(time, gone, gone + 0.12))
      // A run ends with it under his arm. A quarterback, or anyone about to throw, keeps it in front.
      const isRun = runner?.index === index && !pass && gone === never
      if (isRun) {
        if (i) hand.lerp(from(shoulder, -0.12, 0.24, -0.27), has)
      } else hand.lerp(from(neck, sign * 0.07, 0.4, -0.3), has)
    }
    for (const one of tosses!) {
      const { time: when, arrives, how } = one
      if (one.from === index) {
        const give = ramp(time, when - 0.22, when) * (1 - ramp(time, when + 0.08, when + 0.32))
        const at = place(list[one.to], when, 1)
        hand.lerp(how === 'pitch' ? from(neck, sign * 0.1, 0.62, -0.25) : at, give * (i || how === 'pitch' ? 1 : 0.4))
      }
      if (one.to === index) {
        const open = ramp(time, arrives - 0.3, arrives - 0.06) * (1 - ramp(time, arrives + 0.02, arrives + 0.24))
        hand.lerp(how === 'pitch' ? from(neck, sign * 0.12, 0.45, -0.2) : from(neck, sign * 0.1, 0.34, i ? -0.5 : -0.2), open)
        // After a fake he runs hunched over nothing, like he has it.
        if (how === 'fake') hand.lerp(from(neck, sign * 0.04, 0.24, i ? -0.5 : -0.32), ramp(time, when, when + 0.2) * (1 - ramp(time, when + 0.7, when + 1.1)))
      }
    }
  }

  // Where the ball is while it changes hands.
  function handled(people: V[][], inHands: (index: number) => V, time: number): { ball: V; aim: V; spin: number } {
    const heldBy = (index: number) => {
      const joints = people[index]
      const got = tosses!.findLast((one) => one.how !== 'fake' && one.to === index && time >= one.arrives)
      if (runner?.index !== index || pass || !got || got.arrives !== runner.from) return inHands(index)
      const tucked = joints[J.handR].clone().lerp(joints[J.elbowR], 0.35).addScaledVector(UP, 0.07)
      return inHands(index).lerp(tucked, ramp(time, got.arrives + 0.05, got.arrives + 0.35))
    }
    const last = tosses!.findLast((one) => one.how !== 'fake' && time >= one.time)
    if (!last) return { ball: heldBy(quarterback!), aim: facing(at(list[quarterback!].yaw, time)), spin: 0 }
    const long = last.how === 'pitch' ? Math.max(0.08, last.arrives - last.time) : 0.16
    const share = clamp((time - last.time) / long)
    const ball = heldBy(last.to)
    if (share < 1) {
      const start = inHands(last.from)
      const high = last.how === 'pitch' ? 0.08 * start.distanceTo(ball) : 0
      ball.copy(start.lerp(ball, share)).addScaledVector(UP, 4 * high * share * (1 - share))
    }
    return { ball, aim: facing(at(list[last.to].yaw, time)), spin: last.how === 'pitch' && share < 1 ? time * 14 : 0 }
  }

  // The throw goes from where his hand lets go to where hands can reach it.
  const flight = (() => {
    if (!pass || passer === undefined) return undefined
    if (pass.kick) {
      const { type, isBlocked } = pass.kick
      const receiver = list[pass.receiver]
      const from = spot(pass.kick.from, type === 'punt' ? 0.75 : 0.16)
      // Into his arms, through the posts, or wherever it bounced off to.
      const to = receiver ? place(receiver, pass.caught, 1.15).addScaledVector(facing(at(receiver.yaw, pass.caught)), 0.4) : spot(pass.to, type === 'field-goal' && !isBlocked ? 6 : 0.2)
      return { from, to, peak: isBlocked ? 1.6 : type === 'onside' ? 2.2 : type === 'field-goal' ? 6 : 13 }
    }
    const from = posed(passer, pass.thrown)[J.handR].clone()
    const receiver = list[pass.receiver]
    const to = posed(pass.receiver, pass.caught)[J.neck].clone().addScaledVector(facing(at(receiver.yaw, pass.caught)), 0.46).addScaledVector(UP, 0.08)
    const long = from.distanceTo(to)
    return { from, to, peak: long * 0.36 * clamp(long * 0.012, 0.1, 1) }
  })()
  function flightAt(time: number): V {
    if (!flight || !pass) return vector()
    const share = clamp((time - pass.thrown) / Math.max(0.05, pass.caught - pass.thrown))
    return flight.from.clone().lerp(flight.to, share).addScaledVector(UP, 4 * flight.peak * share * (1 - share))
  }

  const falls = tackle ? fallOf([tackle.down, tackle.by].map((index) => ({ index, now: upright(index, end), was: upright(index, end - FALL_STEP / 4) }))) : undefined

  // Before anyone falls.
  function upright(index: number, time: number): V[] {
    if (pass?.receiver !== index || !flight) return posed(index, time)
    // Caught, the ball goes along with whoever has it.
    const me = list[index]
    return posed(index, time, time < pass.caught ? flightAt(time) : flight.to.clone().add(place(me, time)).sub(place(me, pass.caught)))
  }

  function jointsAt(index: number, time: number): V[] {
    const fall = time > end ? falls?.get(index) : undefined
    if (fall) {
      const place = Math.min((time - end) / FALL_STEP, fall.length - 1.001)
      const i = Math.floor(place)
      return fall[i].map((joint, j) => joint.clone().lerp(fall[i + 1][j], place - i))
    }
    return upright(index, time)
  }

  function soft(index: number, time: number): V[] {
    const [first, before, after, last] = [-2, -1, 1, 2].map((step) => jointsAt(index, time + step * BLUR))
    return jointsAt(index, time).map((joint, j) => {
      if (LEGS.has(j)) return joint.multiplyScalar(0.5).addScaledVector(before[j], 0.25).addScaledVector(after[j], 0.25)
      return joint.multiplyScalar(0.3).addScaledVector(before[j], 0.23).addScaledVector(after[j], 0.23).addScaledVector(first[j], 0.12).addScaledVector(last[j], 0.12)
    })
  }

  // Everyone and the ball at one moment.
  function frameAt(time: number): Frame {
    const people = list.map((_, index) => soft(index, time))
    const grass = snapper === undefined ? spot({ x: fieldWidth / 2, y: 0 }, 0.14) : place(list[snapper], 0, 0.14).add(vector(0, 0, -0.5))
    const hasIt = runner && time >= runner.from && (pass || !tosses) ? runner : undefined
    const isFlying = pass !== undefined && time >= pass.thrown && time < pass.caught
    if (isFlying) {
      return { people, ball: flightAt(time), aim: flightAt(time + 0.02).sub(flightAt(time - 0.02)).normalize(), spin: (time - pass.thrown) * 46, isFlying }
    }
    const inHands = (index: number) => {
      const joints = people[index]
      return joints[J.handL].clone().lerp(joints[J.handR], 0.5)
    }
    if (hasIt) {
      const joints = people[hasIt.index]
      const forearm = joints[J.handR].clone().sub(joints[J.elbowR]).normalize()
      const tucked = joints[J.handR].clone().lerp(joints[J.elbowR], 0.35).addScaledVector(UP, 0.07)
      const since = time - hasIt.from
      const start = pass ? inHands(hasIt.index) : inHands(passer ?? hasIt.index)
      // A toss takes a moment to get there.
      const share = ramp(since, 0, pass ? 0.3 : clamp(start.distanceTo(tucked) / 9, 0.18, 0.5))
      return { people, ball: start.lerp(tucked, share), aim: facing(at(list[hasIt.index].yaw, time)).lerp(forearm, share).normalize(), spin: 0, isFlying }
    }
    if (pass && time >= pass.caught && flight) {
      // Knocked down: it drops, bounces once and rolls.
      const since = time - pass.caught
      const drop = Math.sqrt((2 * (flight.to.y - 0.12)) / GRAVITY)
      const hop = since - drop
      const height = hop < 0 ? flight.to.y - (GRAVITY / 2) * since * since : Math.max(0.12, 0.12 + 2.6 * hop - (GRAVITY / 2) * hop * hop)
      const away = flight.to.clone().sub(flight.from).setY(0).normalize()
      return { people, ball: flight.to.clone().addScaledVector(away, 1.1 * (1 - Math.exp(-2 * since))).setY(height), aim: vector(Math.cos(since * 9), Math.sin(since * 9) * Math.exp(-2 * since), 0.4).normalize(), spin: 0, isFlying }
    }
    if (pass?.kick) {
      // Snapped to whoever catches it, then put down for the kick, or sitting on a tee the whole time.
      const { from, snap, type } = pass.kick
      const down = spot(from, type === 'punt' ? 0.75 : 0.16)
      if (snap === undefined || quarterback === undefined) return { people, ball: down, aim: vector(0, 1, -0.2).normalize(), spin: 0, isFlying }
      const share = clamp(time / snap)
      const held = inHands(quarterback)
      if (share < 1) return { people, ball: grass.lerp(held, share).addScaledVector(UP, Math.sin(Math.PI * share) * 0.5), aim: vector(0, 0.1, 1).normalize(), spin: time * 40, isFlying }
      const lower = type === 'punt' ? ramp(time, pass.thrown - 0.22, pass.thrown) : ramp(time, snap, snap + 0.3)
      return { people, ball: held.lerp(down, lower), aim: vector(0, type === 'punt' ? 0.1 : 1, -0.3).normalize(), spin: 0, isFlying }
    }
    if (passer === undefined) return { people, ball: grass, aim: vector(0, 0, -1), spin: 0, isFlying }
    if (tosses && time > 0 && time < loads) {
      const { ball, aim, spin } = handled(people, inHands, time)
      const share = clamp(time / SNAP)
      if (share < 1) ball.copy(grass.lerp(ball, share)).addScaledVector(UP, Math.sin(Math.PI * share) * 0.18)
      return { people, ball, aim, spin: share < 1 ? time * 8 : spin, isFlying }
    }
    const held = inHands(time <= 0 ? (quarterback ?? passer) : passer)
    if (pass) held.lerp(people[passer][J.handR].clone().addScaledVector(UP, 0.03), ramp(time, loads, loads + 0.14))
    const share = clamp(time / SNAP)
    const ball = time <= 0 ? grass : grass.lerp(held, share).addScaledVector(UP, Math.sin(Math.PI * share) * 0.18)
    const aim = facing(at(list[passer].yaw, time)).lerp(vector(1, 0.3, 0), 0.4 * share).normalize()
    if (pass) {
      const windUp = ramp(time, pass.thrown - 0.2, pass.thrown)
      aim.lerp(flightAt(pass.thrown + 0.05).sub(flightAt(pass.thrown)).normalize(), windUp).normalize()
      ball.lerp(flightAt(pass.thrown), ramp(time, pass.thrown - 0.07, pass.thrown))
    }
    return { people, ball, aim, spin: time > 0 && time < SNAP ? time * 8 : 0, isFlying }
  }

  // Where and when each of his steps pushes off, and which way that throws the grass.
  function stepsOf(index: number): { time: number; at: V; push: V; isHard: boolean }[] {
    const me = list[index]
    // The last one only counts if he got to push off it.
    const last = Math.floor(at(me.steps, end) - 0.2)
    return Array.from({ length: Math.max(0, last) }, (_, i) => {
      const step = i + 1
      const time = timeOfStep(me, begin, step + 0.2)
      const isHard = speedOf(me, time) > 1.5 && at(me.force, time) > 11
      const push = vector(-at(me.ax, time), 0, at(me.ay, time)).multiplyScalar(0.09).clampLength(0, 1.6)
      return { time, at: footprint(me, step % 2, step, time).setY(0.05), push, isHard }
    })
  }

  return { frameAt, flightAt, stepsOf, placeAt: (index: number, time: number, up = 0) => place(list[index], time, up) }
}

const BONES: [number, number, number][] = [
  [J.pelvis, J.mid, 1], [J.mid, J.neck, 1], [J.neck, J.head, 1], [J.neck, J.shoulderL, 1], [J.neck, J.shoulderR, 1], [J.shoulderL, J.shoulderR, 1],
  [J.shoulderL, J.elbowL, 1], [J.elbowL, J.handL, 1], [J.shoulderR, J.elbowR, 1], [J.elbowR, J.handR, 1],
  [J.pelvis, J.hipL, 1], [J.pelvis, J.hipR, 1], [J.hipL, J.hipR, 1],
  [J.hipL, J.kneeL, 1], [J.kneeL, J.ankleL, 1], [J.hipR, J.kneeR, 1], [J.kneeR, J.ankleR, 1], [J.ankleL, J.toeL, 1], [J.ankleR, J.toeR, 1],
  // Softer ties that keep a chest a chest.
  [J.shoulderL, J.hipL, 0.5], [J.shoulderR, J.hipR, 0.5], [J.shoulderL, J.hipR, 0.5], [J.shoulderR, J.hipL, 0.5],
  [J.pelvis, J.neck, 0.35], [J.mid, J.head, 0.35], [J.shoulderL, J.mid, 0.6], [J.shoulderR, J.mid, 0.6],
  // The arm that has the ball stays shut.
  [J.shoulderR, J.handR, 0.4], [J.kneeL, J.toeL, 0.3], [J.kneeR, J.toeR, 0.3],
]
// Knees and elbows only fold so far, and legs stay apart.
const LEAST: [number, number, number][] = [
  [J.hipL, J.ankleL, 0.5], [J.hipR, J.ankleR, 0.5], [J.shoulderL, J.handL, 0.3], [J.head, J.pelvis, 0.72],
  [J.kneeL, J.kneeR, 0.2], [J.ankleL, J.ankleR, 0.22], [J.head, J.kneeL, 0.5], [J.head, J.kneeR, 0.5],
]
const TRUNK = [J.pelvis, J.mid, J.neck, J.head]

type Falling = { index: number; now: V[]; was: V[] }

// A tackle. Both bodies let go and fall, with every joint pulling on the next. The first is
// the one with the ball. Gives each one's joints for every frame of the tail.
function fallOf(pair: Falling[]): Map<number, V[][]> {
  const STEPS = 4
  const h = FALL_STEP / STEPS
  const [he, him] = pair
  const bones = pair.map(({ now }) => BONES.map(([a, b, pull]) => ({ a, b, long: now[a].distanceTo(now[b]), pull })))
  // The hit goes from one body into the other.
  const hit = him.now[J.pelvis].clone().sub(him.was[J.pelvis]).sub(he.now[J.pelvis]).add(he.was[J.pelvis])
  for (const j of [J.pelvis, J.mid, J.neck, J.shoulderL, J.shoulderR, J.hipL, J.hipR]) he.was[j].addScaledVector(hit, -0.5)
  // His feet stop, and the rest of him doesn't.
  for (const j of [J.ankleL, J.ankleR, J.toeL, J.toeR]) he.was[j].lerp(he.now[j], 0.5)
  const low = (j: number) => (j === J.head ? 0.24 : j <= J.neck ? 0.12 : 0.06)
  const gap = vector()
  // Moves two joints toward being `long` apart. 'most' only pulls, and 'least' only pushes.
  const tie = (a: V, b: V, long: number, pull: number, only?: 'most' | 'least') => {
    const size = gap.copy(b).sub(a).length() || 1e-4
    if ((only === 'most' && size < long) || (only === 'least' && size > long)) return
    gap.multiplyScalar(((size - long) / size) * 0.5 * pull)
    a.add(gap)
    b.sub(gap)
  }
  const frames = new Map(pair.map(({ index }) => [index, [] as V[][]]))
  const total = Math.ceil(TAIL / FALL_STEP) + 2
  for (let frame = 0; frame < total; frame++) {
    for (const { index, now } of pair) frames.get(index)!.push(now.map((joint) => joint.clone()))
    for (let step = 0; step < STEPS; step++) {
      for (const { now, was } of pair) {
        now.forEach((joint, j) => {
          const moved = joint.clone().sub(was[j]).multiplyScalar(0.9975)
          was[j].copy(joint)
          joint.add(moved)
          joint.y -= GRAVITY * h * h
        })
      }
      for (let pass = 0; pass < 8; pass++) {
        pair.forEach(({ now }, i) => {
          for (const { a, b, long, pull } of bones[i]) tie(now[a], now[b], long, pull)
          for (const [a, b, long] of LEAST) tie(now[a], now[b], long, 0.5, 'least')
          now.forEach((joint, j) => (joint.y = Math.max(low(j), joint.y)))
        })
        // Arms around his waist, until they're both down.
        const wrap = frame * FALL_STEP < 0.75 ? 0.5 : 0.1
        tie(him.now[J.handL], he.now[J.pelvis], 0.2, wrap, 'most')
        tie(him.now[J.handR], he.now[J.mid], 0.2, wrap, 'most')
        for (const a of TRUNK) for (const b of TRUNK) tie(he.now[a], him.now[b], 0.36, 0.5, 'least')
      }
      // Grass grabs.
      for (const { now, was } of pair) {
        now.forEach((joint, j) => {
          if (joint.y > low(j) + 0.012) return
          was[j].x += (joint.x - was[j].x) * 0.045
          was[j].z += (joint.z - was[j].z) * 0.045
          was[j].y = joint.y
        })
      }
    }
  }
  return frames
}
