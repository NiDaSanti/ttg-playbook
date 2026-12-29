import { expect, test } from 'vitest'
import { STILL, armPath, footAt, legPath, streakPath } from './limbs'

const numbers = (path: string) => path.match(/-?[\d.]+/g)!.map(Number)

test('left and right are mirror images', () => {
  const stride = { swing: 0.4, pace: 0.8, grip: 0.2 }
  const [left, right] = [numbers(armPath(-1, stride)), numbers(armPath(1, stride))]
  left.forEach((n, i) => expect(n).toBeCloseTo(i % 2 ? right[i] : -right[i]))
})

test('at a full run, feet reach out past the head on both sides', () => {
  expect(footAt({ swing: 1, pace: 1 })).toBeLessThan(-1)
  expect(footAt({ swing: -1, pace: 1 })).toBeGreaterThan(1)
  expect(numbers(legPath(1, STILL)).at(-1)).toBeCloseTo(footAt(STILL))
})

test('a streak needs somewhere to have been, and is thin at the old end', () => {
  expect(streakPath([{ x: 0, y: 0 }], 1)).toBe('')
  const points = numbers(streakPath([{ x: 0, y: 4 }, { x: 0, y: 2 }, { x: 0, y: 0 }], 0.5))
  expect(points.every(Number.isFinite)).toBe(true)
  // The newest end is a yard wide in all.
  expect(Math.abs(points[4] - points[6])).toBeCloseTo(1)
  expect(points[0]).toBeCloseTo(0)
  // Someone who hasn't moved doesn't break it.
  expect(streakPath([{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 1 }], 1)).not.toContain('NaN')
})
