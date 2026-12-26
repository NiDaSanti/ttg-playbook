import type { Play, Player, Position } from '../types/play'

// Where a player is `time` seconds after the snap.
export function positionAt({ start, path }: Player, time: number): Position {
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

// When the last player stops moving.
export function playDuration({ players }: Play): number {
  return Math.max(0, ...players.flatMap(({ path }) => path.map((point) => point.time)))
}
