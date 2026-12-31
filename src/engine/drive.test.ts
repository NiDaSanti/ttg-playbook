import { expect, test } from 'vitest'
import { afterPlay, callName, gameFieldOf, kickoff, moveBall, placeAt, spotName, switchSides, type Moment } from './drive'
import { DEFAULT_LEAGUE, FORMATS } from './league'
import { freshFirst, type Suggestion } from './results'

const field = gameFieldOf(DEFAULT_LEAGUE)
const ours = (spot: number, down: number, distance: number): Moment => ({ side: 'offense', now: placeAt(field, spot, down, distance) })
const gain = (yards: number) => ({ yards, ending: 'normal' as const })

test('a gain moves the ball and leaves what’s left to go', () => {
  expect(afterPlay(ours(25, 1, 10), gain(7), field)).toEqual(ours(32, 2, 3))
  expect(afterPlay(ours(32, 2, 3), gain(-4), field)).toEqual(ours(28, 3, 7))
  expect(afterPlay(ours(28, 3, 7), gain(7), field)).toEqual(ours(35, 1, 10))
})

test('close to the goal it’s “and goal”, and the red zone turns on by itself', () => {
  const { now } = afterPlay(ours(80, 2, 5), gain(12), field)
  expect(now).toEqual({ down: 1, distance: 8, redZone: true, spot: 92 })
  expect(callName(now, field)).toBe('1st & Goal')
  expect(placeAt(field, 79, 1, 10).redZone).toBe(false)
})

test('moving the ball leaves the first down line alone until the ball gets there', () => {
  const now = placeAt(field, 40, 2, 8)
  expect(moveBall(now, 45, field)).toMatchObject({ spot: 45, down: 2, distance: 3 })
  expect(moveBall(now, 30, field)).toMatchObject({ spot: 30, down: 2, distance: 18 })
  expect(moveBall(now, 47, field)).toMatchObject({ spot: 47, down: 2, distance: 1 })
  // On the line, or past it.
  expect(moveBall(now, 48, field)).toMatchObject({ spot: 48, down: 1, distance: 10 })
  expect(moveBall(now, 60, field)).toMatchObject({ spot: 60, down: 1, distance: 10 })
  // The goal line doesn't move either.
  expect(moveBall(placeAt(field, 92, 1, 8), 80, field)).toMatchObject({ down: 1, distance: 20 })
})

test('the other team gets the ball after a score, a turnover, or a stop on 4th down', () => {
  expect(afterPlay(ours(60, 1, 10), { yards: 40, ending: 'touchdown' }, field)).toEqual({ side: 'defense', now: kickoff(field) })
  expect(afterPlay(ours(60, 1, 10), { yards: 5, ending: 'turnover' }, field)).toEqual({ side: 'defense', now: placeAt(field, 35, 1, 10) })
  expect(afterPlay(ours(60, 4, 3), gain(2), field)).toEqual({ side: 'defense', now: placeAt(field, 38, 1, 10) })
  expect(afterPlay(ours(60, 4, 3), gain(3), field).side).toBe('offense')
})

test('the ball stays on the same blade of grass when the sides switch', () => {
  const moment = ours(30, 3, 4)
  const theirs = switchSides(moment, field)
  expect(spotName(theirs.now.spot, theirs.side, field)).toBe(spotName(30, 'offense', field))
  expect([spotName(30, 'offense', field), spotName(70, 'offense', field), spotName(50, 'defense', field)]).toEqual(['Our 30', 'Their 30', 'Midfield'])
})

test('every kind of football keeps the ball on its own field, whatever happens', () => {
  for (const { league } of FORMATS) {
    const own = gameFieldOf(league)
    let moment: Moment = { side: 'offense', now: kickoff(own) }
    for (let i = 0; i < 300; i++) {
      const ending = i % 23 === 0 ? 'turnover' : i % 31 === 0 ? 'touchdown' : 'normal'
      moment = afterPlay(moment, { yards: ((i * 37) % 60) - 20, ending }, own)
      const { spot, distance, down } = moment.now
      expect(spot).toBeGreaterThanOrEqual(1)
      expect(spot).toBeLessThan(own.length)
      expect(distance).toBeGreaterThanOrEqual(1)
      expect(spot + distance).toBeLessThanOrEqual(own.length)
      expect(down).toBeLessThanOrEqual(4)
    }
  }
})

test('a play that was just called makes room for another, unless it’s much better', () => {
  const option = (id: string, chance: number) => ({ play: { id }, chance }) as Suggestion
  const called = [{ playId: 'a' }] as Parameters<typeof freshFirst>[1]
  const order = (...options: Suggestion[]) => freshFirst(options, called).map(({ play }) => play.id)
  expect(order(option('a', 0.6), option('b', 0.6))).toEqual(['b', 'a'])
  expect(order(option('a', 0.8), option('b', 0.6))).toEqual(['a', 'b'])
})
