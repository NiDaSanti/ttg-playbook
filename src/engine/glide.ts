import type { Player, Position } from '../types/play'
import { positionAt, waitOf } from './motion'

// How movement looks, not what happens: results are still worked out from the plain paths.
// People need a moment to get up to speed, round off their cuts, and take a few steps to stop.

// Seconds to reach full speed, and half of the time it takes to stop.
const LAUNCH = 0.6
const STOP = 0.25
// How much a cut is rounded, in seconds either way.
export const ROUND = 0.12
const SAMPLES = [-2, -1, 0, 1, 2].map((step) => ({ off: step * ROUND, weight: Math.exp(-0.5 * step * step) }))
const TOTAL = SAMPLES.reduce((sum, { weight }) => sum + weight, 0)

type Mover = Pick<Player, 'start' | 'path'> & { motion?: Player['motion'] }

// How far along his path he really is at `time`: a little behind while he gets going, then
// caught up. `end` is when the play ends. Nobody slows down for that.
export function paceOf(mover: Mover, time: number, end = Infinity): number {
  const last = mover.path.at(-1)?.time ?? 0
  const from = waitOf(mover)
  if (time <= from || last <= from) return time
  const launch = Math.min(LAUNCH, (last - from) / 2)
  // Someone in motion is already moving at the snap.
  if (!mover.motion && time < from + launch) {
    const share = (time - from) / launch
    return from + launch * share * share * (2 - share)
  }
  const stop = Math.min(STOP, (last - from) / 4)
  if (last >= end || time < last - stop) return time
  const since = Math.min(time - last + stop, stop * 2)
  return last - stop + since - (since * since) / (stop * 4)
}

// Where to draw someone, with every corner rounded.
export function glideAt(mover: Mover, time: number, end?: number): Position {
  let [x, y] = [0, 0]
  for (const { off, weight } of SAMPLES) {
    const at = positionAt(mover, paceOf(mover, time + off, end))
    x += at.x * weight
    y += at.y * weight
  }
  return { x: x / TOTAL, y: y / TOTAL }
}
