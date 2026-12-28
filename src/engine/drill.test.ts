import { describe, expect, test } from 'vitest'
import { plays } from '../data/plays'
import type { RepResult } from '../types/rep'
import { judgeChoice, judgeLate, judgeThrow, makeRep, nextRep, playsForDrill } from './drill'
import { OPEN, isRun, matchUp, rehearse } from './matchup'
import { playDuration } from './motion'
import { coverageOf } from './options'
import { tallyReps, toughest } from './repStats'

const play = (id: string) => plays.find((option) => option.id === id)!
const names = (list: { id: string }[]) => list.map(({ id }) => id)

test('runs and passes are told apart, and play action counts as a pass', () => {
  for (const option of plays.filter(({ category }) => category === 'offense')) {
    expect([option.id, isRun(option)]).toEqual([option.id, option.kind === 'run'])
  }
})

test('coverages are what they are called', () => {
  expect(['cover-2', 'cover-3', 'cover-4', 'fire-zone'].map((id) => coverageOf(play(id)))).toEqual(Array(4).fill('zone'))
  expect(['2-man', 'sam-edge'].map((id) => coverageOf(play(id)))).toEqual(['man', 'man'])
  expect(coverageOf(play('pinch'))).toBeUndefined()
})

const passes = playsForDrill('open', plays)
const pairs = passes.offense.flatMap((offense) => passes.defense.map((defense) => [offense.name, defense.name, offense, defense] as const))

describe('finding the open man', () => {
  test('every pass has several defenses to practice against', () => {
    for (const offense of passes.offense) {
      const count = passes.defense.filter((defense) => makeRep('open', offense, defense)).length
      expect([offense.id, count >= 3]).toEqual([offense.id, true])
    }
  })

  test.each(pairs)('%s against %s agrees with the matchup', (_a, _b, offense, defense) => {
    const rep = makeRep('open', offense, defense)
    const { outcome } = matchUp(offense, defense)
    // The drill and the play page must never disagree about who was open.
    expect(rep !== undefined).toBe(outcome?.type === 'open')
    if (!rep || outcome?.type !== 'open') return
    const { best, limit } = rep.rehearsal!
    expect(best!.receiver.id).toBe(outcome.receiver.id)
    expect(best!.time).toBeLessThan(limit)
    const verdict = judgeThrow(rep.rehearsal!, best!.receiver.id, best!.time)!
    expect(verdict.isRight).toBe(true)
    expect(rep.viewer.group).toBe('QB')
  })

  test('the play runs long enough to see any throw get there', () => {
    for (const defense of [play('cover-3'), play('sam-edge')]) {
      for (const offense of passes.offense) {
        const { play: whole, receivers, limit, tryThrow } = rehearse(offense, defense)
        const last = Math.max(...receivers.map(({ id }) => tryThrow(id, limit)?.arrives ?? 0))
        expect([offense.id, defense.id, last + 0.5 <= playDuration(whole)]).toEqual([offense.id, defense.id, true])
      }
    }
  })

  test('a covered man is wrong, and it says who was open', () => {
    const rehearsal = rehearse(play('slant'), play('cover-3'))
    const covered = rehearsal.receivers
      .flatMap(({ id }) => [1, 1.4, 1.8].map((time) => ({ id, time, space: rehearsal.tryThrow(id, time)!.space })))
      .find(({ space }) => space < OPEN)!
    const verdict = judgeThrow(rehearsal, covered.id, covered.time)!
    expect([verdict.isRight, verdict.title]).toEqual([false, 'Covered'])
    // The words and the replay are about the same throw.
    expect(verdict.instead).toBeDefined()
    expect(verdict.text).toContain(`${verdict.instead!.receiver.label} was`)
  })

  test('running out of time is wrong', () => {
    const rep = makeRep('open', play('slant'), play('cover-3'))!
    expect(judgeLate(rep)).toMatchObject({ isRight: false })
    expect(judgeLate(rep).text).toContain('open')
  })
})

test('two-answer drills are seen by the right player and judged', () => {
  const run = makeRep('run-pass', play('power'), play('cover-2'))!
  expect([run.viewer.label, run.viewer.side, run.answer]).toEqual(['M', 'defense', 'run'])
  expect(judgeChoice(run, 'run', 0.8).isRight).toBe(true)
  const fake = makeRep('run-pass', play('play-action-post'), play('cover-2'))!
  expect(judgeChoice(fake, 'run', 0.8)).toMatchObject({ isRight: false })
  const zone = makeRep('man-zone', play('slant'), play('cover-3'))!
  expect([zone.viewer.group, zone.answer]).toEqual(['WR', 'zone'])
})

test('both answers come up about as often', () => {
  let seed = 1
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const kind of ['run-pass', 'man-zone'] as const) {
    const answers = Array.from({ length: 60 }, () => nextRep(kind, plays, { random })!.answer)
    const first = answers.filter((answer) => answer === answers[0]).length
    expect(first).toBeGreaterThan(15)
    expect(first).toBeLessThan(45)
  }
})

test('a rep can be kept to one play, and does not repeat right away', () => {
  const first = nextRep('open', plays, { only: 'slant' })!
  const second = nextRep('open', plays, { only: 'slant', last: first })!
  expect(names([first.offense, second.offense])).toEqual(['slant', 'slant'])
  expect(second.defense.id).not.toBe(first.defense.id)
  expect(nextRep('open', plays, { only: 'power' })).toBeUndefined()
})

test('results add up, and the toughest look comes first', () => {
  const rep = (defenseId: string, isRight: boolean, seconds?: number): RepResult => ({
    id: 'r', kind: 'open', offenseId: 'slant', offenseName: 'Slant', defenseId, defenseName: defenseId, isRight, seconds, at: '',
  })
  const reps = [rep('a', true, 1), rep('a', false, 0.2), rep('a', true, 2), rep('b', false), rep('b', false), rep('b', true, 3), rep('c', false)]
  expect(tallyReps(reps)).toEqual({ tries: 7, right: 3, seconds: 2 })
  expect(toughest(reps).map(({ name }) => name)).toEqual(['b', 'a'])
})
