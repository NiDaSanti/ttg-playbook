import { expect, test } from 'vitest'
import type { Game } from '../types/game'
import type { Credit, Result } from '../types/result'
import { FORMATS } from './league'
import { creditsFor, currentGame, lineOf, scorebookOf, yardsOn } from './playerStats'

const play = (changes: Partial<Result>): Result => ({
  id: 'r', playId: 'slant', playName: 'Slant', teamSize: 11, side: 'offense', down: 1, distance: 10, redZone: false, yards: 0, ending: 'normal', gameId: 'g', at: '', ...changes,
})
const pass = (changes: Partial<Result>) => play({ how: 'pass', credits: [{ playerId: 'q', did: 'threw' }, { playerId: 'x', did: 'target' }], ...changes })
const stopBy = (...ids: string[]): Credit[] => ids.map((playerId) => ({ playerId, did: 'stopped' }))
const school = scorebookOf('school')

test('a passer and a receiver share the yards, and misses count as throws', () => {
  const game = [pass({ yards: 12 }), pass({ how: 'incomplete' }), pass({ yards: 30, ending: 'touchdown' }), pass({ yards: 25, how: 'interception', ending: 'turnover' })]
  expect(lineOf(game, 'q', school)).toMatchObject({ throws: 4, completions: 2, passYards: 42, passTouchdowns: 1, picked: 1, fumbles: 0 })
  expect(lineOf(game, 'x', school)).toMatchObject({ targets: 4, catches: 2, catchYards: 42, longCatch: 30, catchTouchdowns: 1, fumbles: 0 })
})

test('a sack is a run in high school and college, and not for the pros', () => {
  const sack = [play({ how: 'sack', yards: -7, credits: [{ playerId: 'q', did: 'threw' }] })]
  expect(lineOf(sack, 'q', school)).toMatchObject({ throws: 0, sacked: 1, runs: 1, runYards: -7 })
  expect(lineOf(sack, 'q', scorebookOf('pro'))).toMatchObject({ throws: 0, sacked: 1, runs: 0, runYards: 0 })
})

test('whoever had the ball gets the fumble', () => {
  const lost = (how: Result['how'], credits: Credit[]) => play({ how, ending: 'turnover', yards: 3, credits })
  expect(lineOf([lost('run', [{ playerId: 'r', did: 'ran' }])], 'r', school)).toMatchObject({ runs: 1, runYards: 3, fumbles: 1 })
  const caught = [lost('pass', [{ playerId: 'q', did: 'threw' }, { playerId: 'x', did: 'target' }])]
  expect([lineOf(caught, 'q', school).fumbles, lineOf(caught, 'x', school).fumbles]).toEqual([0, 1])
})

test('on defense, two players can share a sack', () => {
  const on = (changes: Partial<Result>) => play({ side: 'defense', ...changes })
  const game = [
    on({ credits: stopBy('m'), yards: 4 }),
    on({ how: 'sack', yards: -5, credits: stopBy('m', 'e') }),
    on({ how: 'interception', ending: 'turnover', credits: stopBy('m') }),
    on({ how: 'incomplete', credits: stopBy('m') }),
    on({ ending: 'turnover', credits: stopBy('m') }),
  ]
  expect(lineOf(game, 'm', school)).toMatchObject({ stops: 2, sacks: 0.5, interceptions: 1, brokenUp: 1, recovered: 1 })
  expect(lineOf(game, 'e', school)).toMatchObject({ stops: 1, sacks: 0.5 })
})

test('games are only counted when a player did something in them', () => {
  const game = [pass({ gameId: 'a' }), pass({ gameId: 'a' }), pass({ gameId: 'b' })]
  expect([lineOf(game, 'q', school).games, lineOf(game, 'nobody', school).games]).toEqual([2, 0])
})

test('nobody gets credit for what didn’t happen', () => {
  const picked = { thrower: 'q', ball: 'x', stops: ['m'] }
  expect(creditsFor('offense', 'run', 'normal', picked)).toEqual([{ playerId: 'x', did: 'ran' }])
  expect(creditsFor('offense', 'sack', 'normal', picked)).toEqual([{ playerId: 'q', did: 'threw' }])
  expect(creditsFor('defense', undefined, 'touchdown', picked)).toEqual([])
  expect(creditsFor('offense', 'pass', 'normal', { stops: [] })).toEqual([])
})

test('the ball goes back after a dropped pass, and stays where an interception ended', () => {
  expect([yardsOn('incomplete', 9), yardsOn('interception', 9), yardsOn('sack', 9), yardsOn('sack', -6), yardsOn('run', -2)]).toEqual([0, 9, 0, -6, -2])
})

test('every kind of football has its own words and its own list', () => {
  expect(FORMATS.map(({ id }) => `${id} ${scorebookOf(id).stop.one}`)).toEqual([
    'flag-5 flag pull', 'flag-7 flag pull', 'passing touch', 'six tackle', 'eight tackle', 'nine tackle', 'arena tackle', 'school tackle', 'college tackle', 'pro tackle',
  ])
  expect(scorebookOf('passing')).toMatchObject({ hasRuns: false, hasSacks: false, hasFumbles: false })
})

test('a game goes on while plays are logged, and the newest one is the one being played', () => {
  const game = (id: string, at: string): Game => ({ id, sheet: 'school', at })
  const isRecent = (at: string) => at >= '12'
  expect(currentGame([game('a', '08')], [], 'school', isRecent)).toBeUndefined()
  expect(currentGame([game('a', '08')], [play({ gameId: 'a', at: '13' })], 'school', isRecent)?.id).toBe('a')
  expect(currentGame([game('b', '14'), game('a', '13')], [], 'school', isRecent)?.id).toBe('b')
  expect(currentGame([game('a', '13')], [], 'flag-5', isRecent)).toBeUndefined()
})
