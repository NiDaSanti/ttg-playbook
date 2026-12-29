import { expect, test } from 'vitest'
import { plays } from '../data/plays'
import { glideAt, paceOf } from './glide'
import { positionAt } from './motion'

const path = [{ x: 10, y: 0, time: 0 }, { x: 10, y: 10, time: 1.5 }, { x: 20, y: 10, time: 3 }]
const runner = { start: { x: 10, y: 0 }, path }

test('nobody leaves early, and it takes a moment to get to full speed', () => {
  expect(paceOf(runner, 0)).toBe(0)
  const first = glideAt(runner, 0.1).y - glideAt(runner, 0).y
  const later = glideAt(runner, 0.9).y - glideAt(runner, 0.8).y
  expect(glideAt(runner, 0).y).toBeLessThan(0.25)
  expect(first).toBeLessThan(later * 0.6)
})

test('pace never goes backwards, and ends up at the end', () => {
  for (let time = 0; time < 4; time += 0.02) expect(paceOf(runner, time + 0.02)).toBeGreaterThanOrEqual(paceOf(runner, time))
  expect(paceOf(runner, 4)).toBeCloseTo(3)
  expect(glideAt(runner, 4)).toEqual({ x: expect.closeTo(20), y: expect.closeTo(10) })
})

test('nobody slows down because the play is about to end', () => {
  expect(paceOf(runner, 2.99, 3)).toBeCloseTo(2.99)
  expect(paceOf(runner, 2.99, 5)).toBeLessThan(2.96)
})

test('everyone is still about where the play says, all the way through', () => {
  for (const { players } of plays) {
    for (const player of players) {
      for (let time = 0; time < 4; time += 0.2) {
        const [drawn, real] = [glideAt(player, time), positionAt(player, time)]
        expect(Math.hypot(drawn.x - real.x, drawn.y - real.y)).toBeLessThan(1.1)
      }
    }
  }
})
