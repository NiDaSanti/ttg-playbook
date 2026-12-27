import { expect, test } from 'vitest'
import { plays } from '../data/plays'
import type { Play } from '../types/play'
import { factsOf, formationOf, personnelOf, playersToWatch, summaryOf } from './facts'

const play = (id: string) => plays.find((option) => option.id === id)!
const facts = (id: string) =>
  Object.fromEntries(factsOf(play(id)).map(({ label, value }) => [label, value]))

test.each([
  ['slant', 'Shotgun', '11'],
  ['pistol-smash', 'Pistol', '11'],
  ['power', 'I-Form', '21'],
  ['play-action-boot', 'Under center', '11'],
])('%s lines up in %s with %s personnel', (id, formation, personnel) => {
  expect(formationOf(play(id))).toBe(formation)
  expect(personnelOf(play(id))).toBe(personnel)
})

test('a pass counts routes and blockers', () => {
  expect(facts('slant')).toEqual({
    Formation: 'Shotgun', Personnel: '11', Routes: '4', Deepest: '8 yd', Blocking: '6',
  })
})

test('a run has no routes, only blockers', () => {
  expect(facts('power')).toEqual({ Formation: 'I-Form', Personnel: '21', Blocking: '9' })
})

test('a defense counts its rush, coverage, box and safeties', () => {
  expect(facts('double-a-gap')).toEqual({
    Front: '4-3', Rushing: '6', Covering: '5', 'In the box': '7', Safeties: '0 high',
  })
  expect(summaryOf(play('cover-2'))).toBe('4 rush · 2 high')
})

test('the players to watch fit the kind of play', () => {
  expect([...playersToWatch(play('slant'))]).toEqual(['x'])
  expect([...playersToWatch(play('power'))]).toEqual(['rb'])
  expect(playersToWatch(play('sam-edge'))).toContain('sam')
})

test('every built-in play has something to watch and a down to call it on', () => {
  for (const option of plays) {
    expect(playersToWatch(option).size).toBeGreaterThan(0)
    expect(option.goodOn?.length).toBeGreaterThan(0)
  }
})

test("a coach's unfinished play doesn't break the numbers", () => {
  const empty: Play = { id: 'a', version: 1, name: 'A', category: 'defense', players: [] }
  expect(factsOf(empty)).toEqual([{ label: 'Front', value: '0-0' }, { label: 'Safeties', value: '0 high' }])
  expect(formationOf({ ...empty, category: 'offense' })).toBeUndefined()
})
