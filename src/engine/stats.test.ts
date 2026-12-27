import { expect, test } from 'vitest'
import { plays } from '../data/plays'
import type { Result } from '../types/result'
import { bestCalls, byDown, countFor, tally } from './stats'

let next = 0
const result = (changes: Partial<Result>): Result => ({
  id: `r${next++}`,
  playId: 'slant',
  playName: 'Slant',
  teamSize: 11,
  side: 'offense',
  down: 1,
  distance: 10,
  redZone: false,
  yards: 5,
  ending: 'normal',
  at: '2026-12-26T00:00:00Z',
  ...changes,
})
const many = (count: number, changes: Partial<Result>) =>
  Array.from({ length: count }, () => result(changes))

test('a tally counts what worked and averages the yards', () => {
  expect(tally([result({ yards: 10 }), result({ yards: 0 })])).toEqual({ tries: 2, wins: 1, averageYards: 5 })
  expect(tally([])).toEqual({ tries: 0, wins: 0, averageYards: 0 })
})

test('results are split by down', () => {
  const downs = byDown([result({ down: 1 }), result({ down: 3, yards: 2 })])
  expect(downs.map(({ tries, wins }) => [tries, wins])).toEqual([[1, 1], [0, 0], [1, 0], [0, 0]])
})

test('9 of 10 ranks above 3 of 3, and too few results are left out', () => {
  const results = [
    ...many(9, { playId: 'power' }),
    result({ playId: 'power', yards: 0 }),
    ...many(3, { playId: 'slant' }),
    ...many(2, { playId: 'toss-sweep' }),
    ...many(3, { playId: 'inside-zone', yards: 0 }),
  ]
  expect(bestCalls(plays, results).map(({ play }) => play.id)).toEqual(['power', 'slant'])
})

test('counts the plays for a situation on one side', () => {
  const counted = plays.filter((play) => play.category === 'offense' && play.goodOn?.includes('long'))
  expect(countFor(plays, 'offense', 'long')).toBe(counted.length)
  expect(countFor(plays, 'special-teams', 'long')).toBe(0)
})
