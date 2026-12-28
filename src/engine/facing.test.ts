import { expect, test } from 'vitest'
import type { Player } from '../types/play'
import { facingAt, turnToward } from './facing'

const run = (changes: Partial<Player>, x: number, y: number) =>
  facingAt(
    {
      side: 'offense',
      group: 'WR',
      start: { x: 20, y: 0 },
      path: [
        { x: 20, y: 0, time: 0 },
        { x: 20 + x, y, time: 2 },
      ],
      ...changes,
    },
    1,
  ).angle

test('runners face where they are going', () => {
  expect(run({}, 0, 12)).toBeCloseTo(0)
  expect(run({}, 12, 0)).toBeCloseTo(90)
  expect(run({}, -12, 0)).toBeCloseTo(-90)
})

test('a quarterback dropping back and a backpedaling corner keep their eyes on the play', () => {
  expect(run({ group: 'QB' }, 0, -4)).toBe(0)
  expect(run({ side: 'defense', group: 'DB' }, 0, 6)).toBe(180)
  expect(run({ side: 'defense', group: 'DB' }, 0, 14)).toBeCloseTo(0)
})

test('standing still faces the other team', () => {
  expect(facingAt({ side: 'defense', group: 'LB', start: { x: 20, y: 4 }, path: [] }, 1)).toEqual({ angle: 180, speed: 0 })
})

test('turning goes the short way around', () => {
  expect(turnToward(170, -170, 0.5)).toBeCloseTo(180)
  expect(turnToward(10, -10, 1)).toBeCloseTo(-10)
})
