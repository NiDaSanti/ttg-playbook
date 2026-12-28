import type { Player, Position } from '../../types/play'

export type Shot = 'above' | 'eyes' | 'sideline'
export type Point = { x: number; y: number; z: number }

const EYES = 2.05
// How long the camera takes to come in from its wider start, in seconds after the snap.
const PUSH_IN = 0.9
// How much of the way the camera turns toward the ball.
const TOWARD_BALL = 0.28

// Where the camera goes to follow someone, in field yards with z as height, and what it
// looks at. It always looks the way his team is facing, and never turns with his body,
// which would make people dizzy.
export function cameraFor(
  shot: Shot,
  subject: Pick<Player, 'side' | 'group'> | 'ball',
  at: Position,
  ball: Position,
  time: number,
  fieldWidth: number,
): { from: Point; to: Point } {
  if (shot === 'sideline') {
    const y = subject === 'ball' ? ball.y : at.y
    const x = subject === 'ball' ? ball.x : at.x
    return { from: { x: fieldWidth + 7, y: y * 0.7 - 1, z: 8.5 }, to: { x: fieldWidth / 2 + (x - fieldWidth / 2) * 0.55, y: y * 0.85 + 1, z: 0.8 } }
  }
  const ahead = subject === 'ball' || subject.side === 'offense' ? 1 : -1
  if (shot === 'eyes' && subject !== 'ball') {
    const to = { x: at.x, y: at.y + ahead * 12, z: 1.1 }
    return {
      from: { x: at.x, y: at.y + ahead * 0.32, z: EYES },
      to: { ...to, x: to.x + (ball.x - to.x) * (ahead < 0 ? 0.6 : 0.1) },
    }
  }
  const [back, up] =
    subject === 'ball' ? [7.5, 3.6]
    : subject.group === 'QB' ? [8, 5]
    : subject.group === 'DB' ? [7.5, 5.5]
    : subject.group === 'OL' || subject.group === 'DL' ? [7.5, 5.5]
    : [7, 4.6]
  // Wider before the snap, to see everyone line up.
  const wide = 1 + 0.35 * (1 - Math.min(1, Math.max(0, time / PUSH_IN)))
  const x = at.x + (fieldWidth / 2 - at.x) * 0.08
  const to = { x: at.x, y: at.y + ahead * 10, z: 0.6 }
  return {
    from: { x, y: at.y - ahead * back * wide, z: up * wide },
    to: { ...to, x: to.x + (ball.x - to.x) * TOWARD_BALL },
  }
}

// The next player along the line on the same side, left to right as the camera sees them.
export function neighbor(players: Player[], id: string, by: 1 | -1, places: (player: Player) => Position): string {
  const current = players.find((player) => player.id === id)
  const side = current?.side ?? 'offense'
  const mates = players
    .filter((player) => player.side === side)
    .sort((a, b) => (places(a).x - places(b).x) * (side === 'offense' ? 1 : -1))
  const index = mates.findIndex((player) => player.id === id)
  return mates[(index + by + mates.length) % mates.length]?.id ?? id
}
