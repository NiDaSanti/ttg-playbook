import { expect, test } from 'vitest'
import { plays } from '../data/plays'
import { trimReps } from '../store/reps'
import type { DrillKind, RepResult } from '../types/rep'
import { makeRep } from './drill'
import { ENOUGH, drillsFor, nextUp, orderFor, skillsOf, thisWeek } from './report'

const rep = (changes: Partial<RepResult> = {}): RepResult => ({
  id: 'r', kind: 'run-pass', offenseId: 'slant', offenseName: 'Slant', defenseId: 'cover-3', defenseName: 'Cover 3', isRight: true, seconds: 1, at: '', ...changes,
})
const many = (right: number, wrong: number, changes: Partial<RepResult> = {}) => [
  ...Array.from({ length: wrong }, () => rep({ ...changes, isRight: false })),
  ...Array.from({ length: right }, () => rep(changes)),
]
const skill = (reps: RepResult[], kind: DrillKind, who: Parameters<typeof skillsOf>[1]) => skillsOf(reps, who).find((one) => one.kind === kind)!

test('half right with two answers is only guessing, and with four it isn’t', () => {
  expect(skill(many(10, 10), 'run-pass', 'LB')).toMatchObject({ level: 'work', score: 0 })
  expect(skill(many(13, 7, { kind: 'blitz', choices: 4 }), 'blitz', 'QB').level).toBe('coming')
  expect(skill(many(19, 1), 'run-pass', 'LB').level).toBe('strong')
})

test('a few reps are not enough to judge anyone', () => {
  expect(skill(many(0, ENOUGH - 1), 'run-pass', 'LB').level).toBeUndefined()
  expect(skill(many(0, ENOUGH), 'run-pass', 'LB').level).toBe('work')
})

test('a slow start is forgotten after enough good reps', () => {
  expect(skill([...many(0, 30), ...many(20, 0)], 'run-pass', 'LB').level).toBe('strong')
})

test('a player is only judged on their own position', () => {
  const reps = [...many(0, 10, { kind: 'job', group: 'RB' }), ...many(10, 0, { kind: 'job', group: 'WR' })]
  expect(skill(reps, 'job', 'WR')).toMatchObject({ tries: 10, right: 10 })
  expect(skillsOf(reps, 'WR').map(({ kind }) => kind)).toEqual(['job', 'man-zone'])
})

test('it says what gets mixed up, once it happens twice', () => {
  const wrong = (changes: Partial<RepResult>) => rep({ isRight: false, ...changes })
  const reps = [...many(8, 0), wrong({ said: 'pass', answer: 'run' }), wrong({ said: 'pass', answer: 'run' }), wrong({ said: 'run', answer: 'pass' }), wrong({ seconds: undefined }), wrong({ seconds: undefined }), wrong({ seconds: undefined })]
  expect(skill(reps, 'run-pass', 'LB').mistakes).toEqual([
    { text: 'Ran out of time', times: 3 },
    { text: 'Called pass, it was run', times: 2 },
  ])
})

test('half speed doesn’t make anyone look slow', () => {
  expect(skill([...many(8, 0), ...many(8, 0, { seconds: 5, isSlow: true })], 'run-pass', 'LB').seconds).toBe(1)
})

test('what’s weak comes before what’s new, and nothing comes next when it’s all strong', () => {
  expect(nextUp(skillsOf(many(0, 10), 'LB'))?.kind).toBe('run-pass')
  expect(nextUp(skillsOf([], 'LB'))?.kind).toBe('job')
  const strong = drillsFor('LB').flatMap((kind) => many(20, 0, { kind, group: 'LB' }))
  expect(nextUp(skillsOf(strong, 'LB'))).toBeUndefined()
})

test('a player’s set has more of what they miss, but never only that', () => {
  const reps = [...many(20, 0, { kind: 'job', group: 'LB' }), ...many(0, 20), ...many(20, 0, { kind: 'run-way' })]
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const skills = skillsOf(reps, 'LB')
  const firsts = Array.from({ length: 300 }, () => orderFor(skills, undefined, random)[0])
  const share = firsts.filter((kind) => kind === 'run-pass').length / 300
  expect(share).toBeGreaterThan(0.5)
  expect(new Set(firsts).size).toBe(3)
  expect(orderFor(skills, 'run-pass', random)[0]).not.toBe('run-pass')
})

test('a player sees the play from their own position', () => {
  const find = (id: string) => plays.find((play) => play.id === id)!
  expect(makeRep('man-zone', find('slant'), find('cover-3'))!.viewer.group).toBe('WR')
  expect(makeRep('man-zone', find('slant'), find('cover-3'), Math.random, 'QB')!.viewer.group).toBe('QB')
  // A linebacker can't call a coverage, so it stays with the receiver.
  expect(makeRep('man-zone', find('slant'), find('cover-3'), Math.random, 'LB')!.viewer.group).toBe('WR')
})

test('one busy player doesn’t push out anyone else’s reps', () => {
  const reps = trimReps([...many(5, 0, { playerId: 'a' }), ...many(900, 0, { playerId: 'b' }), ...many(3, 0)])
  const of = (playerId?: string) => reps.filter((one) => one.playerId === playerId).length
  expect([of('a'), of('b'), of()]).toEqual([5, 200, 3])
})

test('only the last seven days count as this week', () => {
  const now = Date.parse('2026-03-09T12:00:00Z')
  expect(thisWeek([rep({ at: '2026-03-08T12:00:00Z' }), rep({ at: '2026-02-20T12:00:00Z' })], now)).toBe(1)
})
