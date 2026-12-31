import { clamp, mix } from '../../engine/blend'

// Arms and legs from above, in yards around the middle of the body. Up is the way he faces.
// They reach out past the head, because from this high that's all you can see of a stride.

type Spot = [x: number, y: number]
export type Stride = {
  // Which way this arm or leg is swinging, from 1 all the way forward to -1 all the way back.
  swing: number
  // How fast he's going, from 0 to 1.
  pace: number
  // Locked up in a block, down in a stance, and an arm going over the top. All 0 to 1.
  grip?: number
  stance?: number
  swim?: number
}

export const STILL: Stride = { swing: 0, pace: 0 }

const between = (a: Spot, b: Spot, share: number): Spot => [mix(a[0], b[0], share), mix(a[1], b[1], share)]
const write = (points: Spot[]) => points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`)

// Elbow and hand of the right arm. The left one is the same, flipped.
const IDLE: [Spot, Spot] = [[1.1, -0.36], [0.76, -0.92]]
const AHEAD: [Spot, Spot] = [[1.08, -0.72], [0.5, -1.5]]
const BEHIND: [Spot, Spot] = [[1.2, 0.62], [1.02, 1.16]]
const BLOCK: [Spot, Spot] = [[1.04, -0.74], [0.5, -1.62]]
const DOWN: [Spot, Spot] = [[0.86, -0.7], [0.5, -1.4]]
const OVER: [Spot, Spot] = [[0.62, -1.02], [-0.3, -1.5]]

export function armPath(side: -1 | 1, { swing, pace, grip = 0, stance = 0, swim = 0 }: Stride): string {
  const [elbow, hand] = [0, 1].map((i) => {
    const running = between(BEHIND[i], AHEAD[i], (clamp(swing, -1, 1) + 1) / 2)
    const free = between(between(IDLE[i], running, pace), DOWN[i], stance)
    return between(between(free, BLOCK[i], grip), OVER[i], swim)
  })
  const flip = ([x, y]: Spot): Spot => [x * side, y]
  const [shoulder, bend, end] = write([[side * 0.7, 0.02], flip(elbow), flip(hand)])
  return `M${shoulder} Q${bend} ${end}`
}

// How far ahead a foot is. Down is behind him.
export const footAt = ({ swing, pace }: Stride): number => 0.14 - swing * pace * 1.42

export const SIDES = [-1, 1] as const
export const SHOULDERS = 'M-0.7 0.02H0.7'

// Both feet, left then right.
export const feetPath = (strides: [Stride, Stride]): string =>
  strides.map((stride, i) => `M${(SIDES[i] * 0.36 - 0.17).toFixed(2)} ${footAt(stride).toFixed(2)}a.17 .34 0 1 0 .34 0a.17 .34 0 1 0 -.34 0`).join('')

export function legPath(side: -1 | 1, stride: Stride): string {
  const [hip, foot] = write([[side * 0.24, 0.06], [side * 0.36, footAt(stride)]])
  return `M${hip} L${foot}`
}

// A streak behind something moving, thin at the oldest end. `points` go from oldest to newest.
export function streakPath(points: { x: number; y: number }[], width: number): string {
  if (points.length < 3) return ''
  const [left, right]: Spot[][] = [[], []]
  points.forEach(({ x, y }, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]]
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const wide = (width * i) / (points.length - 1)
    const [ox, oy] = [(-(b.y - a.y) / long) * wide, ((b.x - a.x) / long) * wide]
    left.push([x + ox, y + oy])
    right.unshift([x - ox, y - oy])
  })
  return `M${write([...left, ...right]).join(' L')} Z`
}
