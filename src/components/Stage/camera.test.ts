import { expect, test } from 'vitest'
import { plays } from '../../data/plays'
import { matchUp } from '../../engine/matchup'
import { cameraFor, isSky, neighbor, skyFor, type SkyShot } from './camera'

const { play } = matchUp(plays.find(({ id }) => id === 'slant')!, plays.find(({ id }) => id === 'cover-3')!)
const player = (label: string, side: string) => play.players.find((option) => option.label === label && option.side === side)!
const ball = { x: 26.65, y: -5 }

test('the camera sits above and behind the quarterback, looking downfield', () => {
  const quarterback = player('Q', 'offense')
  const { from, to } = cameraFor('above', quarterback, quarterback.start, ball, 2, 53.3)
  expect(from.y).toBeLessThan(quarterback.start.y - 5)
  expect(from.z).toBeGreaterThan(4)
  expect(to.y).toBeGreaterThan(quarterback.start.y)
})

test('behind a defender it looks the other way, at the offense', () => {
  const safety = player('FS', 'defense')
  const { from, to } = cameraFor('above', safety, safety.start, ball, 2, 53.3)
  expect(from.y).toBeGreaterThan(safety.start.y)
  expect(to.y).toBeLessThan(safety.start.y)
})

test('it starts wider before the snap', () => {
  const quarterback = player('Q', 'offense')
  const height = (time: number) => cameraFor('above', quarterback, quarterback.start, ball, time, 53.3).from.z
  expect(height(0)).toBeGreaterThan(height(2))
})

test('next and previous go around all eleven and come back', () => {
  const start = player('Q', 'offense').id
  const seen = new Set<string>()
  let id = start
  for (let i = 0; i < 11; i++) {
    seen.add(id)
    id = neighbor(play.players, id, 1, ({ start }) => start)
  }
  expect([seen.size, id]).toEqual([11, start])
  expect(neighbor(play.players, neighbor(play.players, start, 1, (p) => p.start), -1, (p) => p.start)).toBe(start)
})

test('close up, it’s low and near, on the side with more field', () => {
  const receiver = player('X', 'offense')
  const { from } = cameraFor('close', receiver, receiver.start, ball, 1, 53.3)
  expect(from.z).toBeLessThan(2.5)
  expect(from.x).toBeGreaterThan(receiver.start.x)
  expect(from.y).toBeLessThan(receiver.start.y)
})

test('the sky views get higher, and all look downfield', () => {
  const heights = (['skycam', 'all-22', 'birds-eye'] satisfies SkyShot[]).map((shot) => {
    const { from, to } = skyFor(shot, ball, 0, 53.3, 1.6)
    expect(from.y).toBeLessThan(to.y)
    return from.z
  })
  expect(heights).toEqual([...heights].sort((a, b) => a - b))
  expect([isSky('skycam'), isSky('eyes'), isSky(null)]).toEqual([true, false, false])
})

test('all 22 can be seen side to side, on a computer and an upright phone', () => {
  for (const aspect of [0.55, 1, 1.6, 2.1]) {
    for (const shot of ['all-22', 'birds-eye'] as const) {
      const { from, to, fov } = skyFor(shot, ball, 0, 53.3, aspect)
      const away = Math.hypot(from.y - to.y, from.z - to.z)
      const seen = 2 * away * Math.tan((fov * Math.PI) / 360) * aspect
      expect([shot, aspect, seen > 40]).toEqual([shot, aspect, true])
    }
  }
})

test('Skycam comes in closer once the ball is out', () => {
  expect(skyFor('skycam', ball, 1, 53.3, 1.6).from.z).toBeLessThan(skyFor('skycam', ball, 0, 53.3, 1.6).from.z)
})
