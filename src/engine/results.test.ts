import { describe, expect, test } from 'vitest'
import { plays } from '../data/plays'
import type { Result } from '../types/result'
import { FIRST_AND_TEN, nextDown, recordOf, situationOf, suggest, worked } from './results'

const play = (id: string) => plays.find((option) => option.id === id)!
const offense = plays.filter((option) => option.category === 'offense')

const result = (changes: Partial<Result> = {}): Result => ({
  ...FIRST_AND_TEN,
  id: 'r', playId: 'slant', playName: 'Slant', teamSize: 11, side: 'offense', yards: 5, ending: 'normal', at: '',
  ...changes,
})
const many = (n: number, changes: Partial<Result>) => Array.from({ length: n }, () => result(changes))

test.each([
  [1, 10, 'first'], [2, 8, 'first'], [2, 5, 'medium'], [3, 2, 'short'], [4, 1, 'short'],
  [3, 5, 'medium'], [3, 8, 'long'], [2, 15, 'long'],
])('down %i with %i to go is %s', (down, distance, situation) => {
  expect(situationOf({ down, distance, redZone: false })).toBe(situation)
  expect(situationOf({ down, distance, redZone: true })).toBe('red-zone')
})

describe('a call worked', () => {
  test.each([
    [1, 10, 4, true], [1, 10, 3, false], [2, 10, 6, true], [2, 10, 5, false],
    [3, 5, 5, true], [3, 5, 4, false], [4, 1, 1, true], [4, 1, 0, false],
  ])('down %i, %i to go, gain of %i: %s', (down, distance, yards, expected) => {
    expect(worked(result({ down, distance, yards }))).toBe(expected)
    // The same gain is the opposite for the defense.
    expect(worked(result({ down, distance, yards, side: 'defense' }))).toBe(!expected)
  })

  test('a touchdown always works, a turnover never does', () => {
    expect(worked(result({ yards: 1, ending: 'touchdown' }))).toBe(true)
    expect(worked(result({ yards: 30, ending: 'turnover' }))).toBe(false)
    expect(worked(result({ yards: 30, ending: 'turnover', side: 'defense' }))).toBe(true)
  })
})

test('the record counts only that play', () => {
  const results = [result({ yards: 8 }), result({ yards: -2 }), result({ playId: 'power' })]
  expect(recordOf('slant', results)).toEqual({ tries: 2, wins: 1, averageYards: 3 })
  expect(recordOf('toss-sweep', results)).toEqual({ tries: 0, wins: 0, averageYards: 0 })
})

describe('suggestions', () => {
  const thirdAndLong = { down: 3, distance: 9, redZone: false }

  test('start from the playbook', () => {
    const [best] = suggest(offense, thirdAndLong, play('fire-zone'), [])
    expect(best.play.id).toBe('shotgun-rb-screen')
    expect(best.reasons).toEqual(['Beats Fire Zone Blitz', 'Good on 3rd & long'])
    expect(suggest(offense, FIRST_AND_TEN, play('fire-zone'), []).at(-1)!.play.id).toBe('slant')
  })

  test('real results overrule the playbook', () => {
    const failures = many(8, { ...thirdAndLong, playId: 'shotgun-rb-screen', opponentId: 'fire-zone', yards: 0 })
    const wins = many(8, { ...thirdAndLong, playId: 'power', opponentId: 'fire-zone', yards: 12 })
    const ranked = suggest(offense, thirdAndLong, play('fire-zone'), [...failures, ...wins])
    expect(ranked[0].play.id).toBe('power')
    expect(ranked.at(-1)!.play.id).toBe('shotgun-rb-screen')
  })

  test('one lucky result does not make a sure thing', () => {
    const [best] = suggest([play('power')], FIRST_AND_TEN, undefined, [result({ playId: 'power', yards: 40 })])
    expect(best.chance).toBeCloseTo(0.6)
  })

  test('results from this down count more than others', () => {
    const chance = (changes: Partial<Result>) =>
      suggest([play('power')], thirdAndLong, undefined, many(5, { playId: 'power', yards: 20, ...changes }))[0].chance
    expect(chance(thirdAndLong)).toBeGreaterThan(chance(FIRST_AND_TEN))
  })
})

describe('the next down', () => {
  const second = { down: 2, distance: 6, redZone: true }
  test.each([
    ['a short gain', second, 2, 'normal', { down: 3, distance: 4, redZone: true }],
    ['a loss', second, -5, 'normal', { down: 3, distance: 11, redZone: true }],
    ['a first down', second, 6, 'normal', { down: 1, distance: 10, redZone: true }],
    ['a touchdown', second, 6, 'touchdown', FIRST_AND_TEN],
    ['a turnover', second, 0, 'turnover', FIRST_AND_TEN],
    ['a failed 4th', { ...second, down: 4 }, 1, 'normal', FIRST_AND_TEN],
  ] as const)('after %s', (_, now, yards, ending, expected) => {
    expect(nextDown(now, { yards, ending })).toEqual(expected)
  })
})
