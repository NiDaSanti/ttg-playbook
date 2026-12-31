import type { Play, Player, Position } from '../types/play'

// A player going farther than this, in yards, has to get past the line, so he goes behind it.
const LONG = 10
const BEHIND = -3
// How far along he is, in yards, by the time he's behind it.
const TURN_IN = 3

// The way a player in motion goes, from where he lines up to where he is at the snap.
// Offense passes behind the line. Defenders following him run straight.
export function motionPath(from: Position, start: Position): Position[] {
  const ends = [{ x: from.x, y: from.y }, { x: start.x, y: start.y }]
  const across = start.x - from.x
  if (Math.abs(across) <= LONG || from.y > 0.5 || start.y > 0.5) return ends
  const step = Math.sign(across) * TURN_IN
  return [
    ends[0],
    { x: from.x + step, y: Math.min(from.y, BEHIND) },
    { x: start.x - step, y: Math.min(start.y, BEHIND) },
    ends[1],
  ]
}

// Seconds everyone is set before the first man moves.
const SET = 0.6

// When a play starts: 0, or before the snap if someone goes in motion.
export function playStart({ players }: Pick<Play, 'players'>): number {
  const longest = Math.max(0, ...players.map(({ motion }) => motion?.seconds ?? 0))
  return longest > 0 ? -(longest + SET) : 0
}

function along(points: Position[], share: number): Position {
  let left = pathLength(points) * share
  for (let i = 1; i < points.length; i++) {
    const [from, to] = [points[i - 1], points[i]]
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    if (left <= length && length > 0) {
      return { x: from.x + ((to.x - from.x) * left) / length, y: from.y + ((to.y - from.y) * left) / length }
    }
    left -= length
  }
  return points[points.length - 1]
}

// Where a player is `time` seconds after the snap. Before the snap, time is negative.
export function positionAt(
  { start, motion, path }: Pick<Player, 'start' | 'motion' | 'path'>,
  time: number,
): Position {
  if (motion && time < 0) {
    // He waits at his first spot, then arrives at his start right at the snap.
    return along(motionPath(motion, start), Math.max(0, 1 + time / motion.seconds))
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

// Seconds he stands still after the snap before he goes.
export function waitOf({ path: [from, to] }: Pick<Player, 'path'>): number {
  return from && to && from.x === to.x && from.y === to.y ? to.time : 0
}

// How far a path travels, in yards.
export function pathLength(path: Position[]) {
  return path
    .slice(1)
    .reduce((sum, { x, y }, i) => sum + Math.hypot(x - path[i].x, y - path[i].y), 0)
}

// When the last player stops moving.
export function playDuration({ players }: Play): number {
  // One at a time. Handing Math.max a very long list crashes it.
  return players.reduce((last, { path }) => path.reduce((max, { time }) => Math.max(max, time), last), 0)
}
