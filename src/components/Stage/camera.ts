import type { Player, Position } from '../../types/play'

export type SkyShot = 'skycam' | 'all-22' | 'birds-eye'
export type Shot = 'above' | 'close' | 'eyes' | 'sideline' | SkyShot
export type Point = { x: number; y: number; z: number }

const SKY: string[] = ['skycam', 'all-22', 'birds-eye'] satisfies SkyShot[]
export const isSky = (shot: string | null): shot is SkyShot => shot !== null && SKY.includes(shot)

const EYES = 2.05
// How long the camera takes to come in from its wider start, in seconds after the snap.
const PUSH_IN = 0.9
// How much of the way the camera turns toward the ball.
const TOWARD_BALL = 0.28

// Where the camera goes to follow someone, in field yards with z as height, and what it
// looks at. It always looks the way his team is facing, and never turns with his body,
// which would make people dizzy.
export function cameraFor(
  shot: Exclude<Shot, SkyShot>,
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
  if (shot === 'close') {
    // Low, just behind, and on the side with more field.
    const side = at.x < fieldWidth / 2 ? 1 : -1
    return { from: { x: at.x + side * 2.6, y: at.y - ahead * 4.8, z: 1.8 }, to: { x: at.x + side * 0.35, y: at.y + ahead * 1.2, z: 1.05 } }
  }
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

// From the sky, always looking the way the offense is going. `sent` goes from 0 to 1 as the
// ball leaves the quarterback, and `aspect` is the width of the screen over its height.
export function skyFor(shot: SkyShot, ball: Position, sent: number, fieldWidth: number, aspect: number): { from: Point; to: Point; fov: number } {
  const middle = fieldWidth / 2
  // An upright phone has to back up to see from side to side.
  const tall = Math.min(0.8, Math.max(0, 1.25 - aspect))
  const between = (a: number, b: number) => a + (b - a) * sent
  // A narrow field fits from closer.
  const share = Math.min(1, fieldWidth / 53.3 + 0.15)
  const toward = (by: number) => middle + (ball.x - middle) * by
  if (shot === 'skycam') {
    // Wide enough for the whole formation, then in and down with the ball.
    const y = Math.max(-5, ball.y * 0.85)
    return {
      from: { x: toward(0.5), y: y - (between(18, 12.5) + tall * 14) * share, z: (between(13, 8.2) + tall * 10) * share },
      to: { x: toward(0.68), y: y + between(8, 6.5), z: 0.4 },
      fov: between(50, 44) + tall * 14,
    }
  }
  if (shot === 'all-22') {
    const to = { x: middle, y: 3.5 + ball.y * 0.25, z: 0 }
    return { from: { x: middle, y: to.y - (34.5 + tall * 44) * share, z: (28 + tall * 40) * share }, to, fov: 42 + tall * 16 }
  }
  // Straight down, but a hair behind, so downfield is always up.
  const to = { x: toward(0.25), y: 3.5 + ball.y * 0.4, z: 0 }
  return { from: { ...to, y: to.y - 0.05, z: (46 + tall * 68) * share }, to, fov: 40 + tall * 6 }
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
