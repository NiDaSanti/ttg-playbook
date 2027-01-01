import { expect, test } from 'vitest'
import type { GameEvent } from '../types/game'
import type { Result } from '../types/result'
import { afterMiss, afterPenalty, afterPlay, afterPunt, gameFieldOf, kickLength, placeAt, type Moment } from './drive'
import { askAfter, drivesOf, logOf, periodOf, recapOf, scoreOf, secondHalfSide, timeoutsLeft } from './gameLog'
import { gameRulesOf, periodName } from './gameRules'
import { DEFAULT_LEAGUE, FORMATS } from './league'

let clock = 0
const at = () => new Date(Date.UTC(2026, 0, 1, 0, 0, clock++)).toISOString()
const play = (changes: Partial<Result> = {}): Result => ({
  id: `p${clock}`, playId: 'slant', playName: 'Slant', teamSize: 11, side: 'offense', down: 1, distance: 10, redZone: false, yards: 5, ending: 'normal', gameId: 'g', at: at(), ...changes,
})
const event = (changes: Partial<GameEvent>): GameEvent => ({
  id: `e${clock}`, gameId: 'g', kind: 'score', side: 'offense', team: 'us', points: 0, down: 1, distance: 10, redZone: false, spot: 25, at: at(), ...changes,
})
const log = (...list: (Result | GameEvent)[]) => logOf('g', list.filter((one) => 'playId' in one), list.filter((one) => 'kind' in one))
const school = gameRulesOf('school')
const field = gameFieldOf(DEFAULT_LEAGUE)
const on = (side: Moment['side'], spot: number, down = 1, distance = 10): Moment => ({ side, now: placeAt(field, spot, down, distance) })

test('the score is added up from everything that happened', () => {
  const game = log(
    play({ ending: 'touchdown' }), event({ kind: 'extra-point', points: 1 }),
    play({ side: 'defense', ending: 'touchdown' }), event({ kind: 'extra-point', team: 'them' }),
    event({ kind: 'field-goal', points: 3 }),
    play({ side: 'defense', ending: 'safety' }),
    play({ ending: 'turnover', returned: true }),
    event({ kind: 'punt', team: 'them', side: 'defense', yards: 30, returned: true }),
    event({ team: 'them', points: -1 }),
  )
  expect(scoreOf(game)).toEqual({ us: 7 + 3 + 2 + 6, them: 6 + 6 - 1 })
})

test('another game’s plays don’t count', () => {
  expect(scoreOf(log(play({ gameId: 'other', ending: 'touchdown' }), play({ gameId: undefined, ending: 'touchdown' })))).toEqual({ us: 0, them: 0 })
  expect(logOf(undefined, [play({ gameId: undefined })], [])).toEqual([])
})

test('it asks for the extra point after any touchdown, and about a run back after a turnover or a punt', () => {
  const ask = (one: Result | GameEvent) => askAfter(log(one).at(-1))
  expect(ask(play({ ending: 'touchdown' }))).toBe('extra-point')
  expect(ask(play({ ending: 'turnover' }))).toBe('returned')
  expect(ask(play({ ending: 'turnover', returned: true }))).toBe('extra-point')
  expect(ask(event({ kind: 'punt', yards: 30 }))).toBe('returned')
  // Nobody kicked it.
  expect(ask(event({ kind: 'punt' }))).toBeUndefined()
  expect(ask(event({ points: 6 }))).toBeUndefined()
  expect(ask(play())).toBeUndefined()
})

test('timeouts come back at halftime, not after every quarter', () => {
  const used = [event({ kind: 'timeout' }), event({ kind: 'timeout' }), event({ kind: 'timeout', team: 'them' })]
  expect(timeoutsLeft(log(...used), school)).toEqual({ us: 1, them: 2 })
  expect(timeoutsLeft(log(...used, event({ kind: 'period', period: 2 })), school)).toEqual({ us: 1, them: 2 })
  const second = log(...used, event({ kind: 'period', period: 2 }), event({ kind: 'period', period: 3 }), event({ kind: 'timeout' }))
  expect([timeoutsLeft(second, school), periodOf(second)]).toEqual([{ us: 2, them: 3 }, 3])
})

test('whoever kicked off gets the ball after halftime', () => {
  expect(secondHalfSide(log(play(), play({ side: 'defense' })))).toBe('defense')
  expect(secondHalfSide(log(play({ side: 'defense' })))).toBe('offense')
})

test('a drive ends with a score, a kick, a turnover or halftime, and keeps its extra point', () => {
  const game = log(
    play(), play({ ending: 'touchdown', yards: 70 }), event({ kind: 'extra-point', points: 1 }),
    play({ side: 'defense' }), event({ kind: 'punt', side: 'defense', team: 'them', yards: 40 }),
    play(), event({ kind: 'period', period: 2 }), play(), event({ kind: 'period', period: 3 }), play(),
  )
  expect(drivesOf(game, school).map(({ side, plays, yards, entries }) => [side, plays, yards, entries.length])).toEqual([
    ['offense', 2, 75, 3], ['defense', 1, 5, 2], ['offense', 2, 10, 4], ['offense', 1, 5, 1],
  ])
})

test('the recap says what works, by what really happened', () => {
  const game = log(play({ yards: 8 }), play({ yards: 6 }), play({ playId: 'power', playName: 'Power', yards: -1 }), play({ playId: 'power', playName: 'Power', yards: 1, down: 3, distance: 2 }), play({ yards: 4, how: 'run', down: 3, distance: 4, opponentId: 'cover-3' }))
  const { all, runs, passes, late, calls, looks } = recapOf(game, 'offense', (id) => id === 'power')
  expect([all.tries, runs.tries, passes.tries]).toEqual([5, 3, 2])
  expect(late).toEqual({ tries: 2, made: 1 })
  expect(calls.map(({ name, worked, tries }) => `${name} ${worked}/${tries}`)).toEqual(['Slant 3/3', 'Power 0/2'])
  expect(looks).toEqual([{ id: 'cover-3', times: 1 }])
})

test('a punt goes over at the spot, and comes out to the 20 from the end zone', () => {
  expect(afterPunt(on('offense', 30), 70, field)).toEqual(on('defense', 30))
  expect(afterPunt(on('offense', 60), 100, field)).toEqual(on('defense', 20))
})

test('a missed field goal never leaves the other team inside its 20', () => {
  expect(kickLength(on('offense', 75).now, field)).toBe(42)
  expect(afterMiss(on('offense', 60), 0, field)).toEqual(on('defense', 40))
  expect(afterMiss(on('offense', 60), 7, field)).toEqual(on('defense', 47))
  expect(afterMiss(on('offense', 90), 0, field)).toEqual(on('defense', 20))
})

test('penalties keep the down, and never move more than half the way', () => {
  const foul = { onOffense: true, yards: 10, firstDown: false, losesDown: false }
  expect(afterPenalty(on('offense', 40, 2, 5), foul, field)).toEqual({ ...on('offense', 30, 2, 15), moved: 10 })
  expect(afterPenalty(on('offense', 8, 1, 10), foul, field)).toMatchObject({ moved: 4, now: { spot: 4, distance: 14 } })
  expect(afterPenalty(on('offense', 40, 4, 5), { ...foul, losesDown: true }, field)).toMatchObject({ side: 'defense', now: { spot: 70, down: 1 } })
  const theirs = { ...foul, onOffense: false, yards: 5 }
  expect(afterPenalty(on('offense', 40, 3, 9), theirs, field)).toMatchObject({ now: { spot: 45, down: 3, distance: 4 } })
  expect(afterPenalty(on('offense', 40, 3, 4), theirs, field)).toMatchObject({ now: { spot: 45, down: 1, distance: 10 } })
  expect(afterPenalty(on('offense', 40, 3, 9), { ...theirs, firstDown: true }, field)).toMatchObject({ now: { spot: 45, down: 1, distance: 10 } })
})

test('after a safety the other team gets the ball', () => {
  expect(afterPlay(on('offense', 3), { yards: -3, ending: 'safety' }, field).side).toBe('defense')
})

test('every kind of football has its own way to score', () => {
  const kicks = FORMATS.map(({ id }) => `${id} ${gameRulesOf(id).punt ?? 'no punt'} ${gameRulesOf(id).fieldGoal ?? 0}`)
  expect(kicks).toEqual(['flag-5 give 0', 'flag-7 give 0', 'passing no punt 0', 'six kick 4', 'eight kick 3', 'nine kick 3', 'arena no punt 3', 'school kick 3', 'college kick 3', 'pro kick 3'])
  expect([periodName(4, school), periodName(5, school), periodName(2, gameRulesOf('flag-5'))]).toEqual(['4th quarter', 'Overtime', '2nd half'])
})
