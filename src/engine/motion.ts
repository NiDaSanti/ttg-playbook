import type { Play, Player, Position } from '../types/play'

// Where a player is `time` seconds after the snap. Before the snap, time is negative.
export function positionAt(
  { start, motion, path }: Pick<Player, 'start' | 'motion' | 'path'>,
  time: number,
): Position {
  if (motion && time < 0) {
    // He waits at his first spot, then arrives at his start right at the snap.
    const progress = Math.max(0, 1 + time / motion.seconds)
    return {
      x: motion.x + (start.x - motion.x) * progress,
      y: motion.y + (start.y - motion.y) * progress,
    }
  }
  const next = path.findIndex((point) => point.time > time)
  if (next === 0 || path.length === 0) return start
  if (next === -1) {
    const { x, y } = path[path.length - 1]
    return { x, y }
  }
  const from = path[next - 1]
  const to = path[next]
  const progress = (time - from.time) / (to.time - from.time)
  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
  }
}

// Ends every path at `time`, wherever each player is by then.
export function stopPlayersAt(players: Player[], time = Infinity): Player[] {
  return players.map((player) => {
    const last = player.path.at(-1)
    if (!last || last.time <= time) return player
    const before = player.path.filter((point) => point.time < time)
    return { ...player, path: [...before, { ...positionAt(player, time), time }] }
  })
}

// How far a path travels, in yards.
export function pathLength(path: Position[]) {
  return path
    .slice(1)
    .reduce((sum, { x, y }, i) => sum + Math.hypot(x - path[i].x, y - path[i].y), 0)
}

// When the last player stops moving.
export function playDuration({ players }: Play): number {
  return Math.max(0, ...players.flatMap(({ path }) => path.map((point) => point.time)))
}
