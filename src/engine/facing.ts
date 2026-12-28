import type { Player } from '../types/play'
import { positionAt } from './motion'

const LOOK = 0.08
// Yards per second. Slower than this he's shuffling, and keeps his eyes on the ball.
const RUNNING = 4.6
const STANDING = 0.5

// Which way a player's body points, in degrees clockwise from straight downfield, and
// how fast he's going.
export function facingAt(
  player: Pick<Player, 'side' | 'group' | 'start' | 'motion' | 'path'>,
  time: number,
): { angle: number; speed: number } {
  const from = positionAt(player, time - LOOK)
  const to = positionAt(player, time + LOOK)
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const speed = Math.hypot(dx, dy) / (LOOK * 2)
  const isOffense = player.side === 'offense'
  const ready = isOffense ? 0 : 180
  if (speed < STANDING) return { angle: ready, speed: 0 }
  // Passers and linemen drop back without turning around, and defenders backpedal.
  const backsUp = isOffense
    ? dy < 0 && (player.group === 'QB' || player.group === 'OL') && Math.abs(dx) < Math.abs(dy) * 2
    : dy > 0 && speed < RUNNING
  if (backsUp) return { angle: ready, speed }
  return { angle: (Math.atan2(dx, dy) * 180) / Math.PI, speed }
}

// Turns part of the way from one angle to another, the short way around.
export function turnToward(from: number, to: number, share: number): number {
  const apart = ((((to - from) % 360) + 540) % 360) - 180
  return from + apart * share
}
