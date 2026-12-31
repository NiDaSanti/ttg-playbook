import { describe, expect, test } from 'vitest'
import { plays } from '../data/plays'
import type { RepResult } from '../types/rep'
import { playsFor } from '../data/book'
import { CHOICES, DRILLS_ON, blitzSide, countAsks, judgeChoice, judgeLate, judgeThrow, makeRep, nextRep, playsForDrill, type Rep } from './drill'
import { FORMATS } from './league'
import { OPEN, isRun, matchUp, rehearse } from './matchup'
import { playDuration } from './motion'
import { coverageOf } from './options'
import { habitOf, lately, longestRun, tallyReps, toughest } from './repStats'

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
  const first = nextRep('open', plays, { only: ['slant'] })!
  const second = nextRep('open', plays, { only: ['slant'], done: [first] })!
  expect(names([first.offense, second.offense])).toEqual(['slant', 'slant'])
  expect(second.defense.id).not.toBe(first.defense.id)
  expect(nextRep('open', plays, { only: ['power'] })).toBeUndefined()
})

test('results add up, and the toughest look comes first', () => {
  const rep = (defenseId: string, isRight: boolean, seconds?: number): RepResult => ({
    id: 'r', kind: 'open', offenseId: 'slant', offenseName: 'Slant', defenseId, defenseName: defenseId, isRight, seconds, at: '',
  })
  const reps = [rep('a', true, 1), rep('a', false, 0.2), rep('a', true, 2), rep('b', false), rep('b', false), rep('b', true, 3), rep('c', false)]
  expect(tallyReps(reps)).toEqual({ tries: 7, right: 3, seconds: 2 })
  expect(toughest(reps).map(({ name }) => name)).toEqual(['b', 'c', 'a'])
})

const seeded = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

test.each(FORMATS)('every position has a job to practice in $name', ({ id, league }) => {
  const book = playsFor(league.playersPerSide, [], id)
  const random = seeded()
  for (const group of ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB'] as const) {
    if (countAsks(book, group) === 0) continue
    for (let i = 0; i < 5; i++) {
      const rep = nextRep('job', book, { who: group, random })!
      expect([rep.viewer.group, rep.play.players.includes(rep.viewer)]).toEqual([group, true])
      expect(rep.question!.choices).toContain(rep.answer)
      expect(judgeChoice(rep, rep.answer!, 0)).toMatchObject({ isRight: true, title: 'You know it' })
      const wrong = rep.question!.choices.find((choice) => choice !== rep.answer)!
      expect(judgeChoice(rep, wrong, 0)).toMatchObject({ isRight: false, title: `It’s ${rep.answer}` })
    }
  }
})

test('practicing one play asks each thing once before asking anything again', () => {
  const total = countAsks([play('slant')])
  const random = seeded()
  const done: Rep[] = []
  for (let i = 0; i < total; i++) done.push(nextRep('job', plays, { only: ['slant'], done, random })!)
  expect(new Set(done.map(({ viewer, question }) => `${viewer.id} ${question!.text}`)).size).toBe(total)
  // With nothing new left, it still has something to ask.
  expect(nextRep('job', plays, { only: ['slant'], done, random })).toBeDefined()
})

test('what was missed comes up more often, but doesn’t take over', () => {
  const random = seeded()
  const again = ['cover-3', '2-man', 'cover-4']
  const share = (missed: string[]) => Array.from({ length: 200 }, () => nextRep('man-zone', plays, { again: missed, random })!).filter(({ defense }) => again.includes(defense.id)).length / 200
  const [usual, more] = [share([]), share(again)]
  expect(more).toBeGreaterThan(usual + 0.15)
  expect(more).toBeLessThan(0.8)
})

test('getting it right twice in a row takes it off the list', () => {
  const rep = (isRight: boolean): RepResult => ({ id: 'r', kind: 'job', group: 'LB', offenseId: 'slant', offenseName: 'Slant', defenseId: 'cover-3', defenseName: 'Cover 3', isRight, at: '' })
  expect(toughest([rep(false), rep(true)])).toMatchObject([{ name: 'Cover 3', group: 'LB', missed: 1, tries: 2 }])
  expect(toughest([rep(false), rep(true), rep(true)])).toEqual([])
  expect(toughest([rep(false), rep(true), rep(true), rep(false)])).toHaveLength(1)
})

test('days in a row last until a whole day is missed', () => {
  const now = new Date(2026, 2, 9, 8)
  const on = (...days: number[]) => days.map((day): RepResult => ({ id: 'r', kind: 'open', offenseId: 'a', offenseName: 'A', defenseId: 'b', defenseName: 'B', isRight: true, at: new Date(2026, 2, day, 23, 30).toISOString() }))
  expect(habitOf(on(7, 8, 9, 9), now)).toEqual({ today: 2, days: 3 })
  expect(habitOf(on(7, 8), now)).toEqual({ today: 0, days: 2 })
  expect(habitOf(on(6, 7), now)).toEqual({ today: 0, days: 0 })
  expect(habitOf([], now)).toEqual({ today: 0, days: 0 })
})

test('lately looks at the last ten, next to the ten before', () => {
  const reps = Array.from({ length: 20 }, (_, i): RepResult => ({ id: `${i}`, kind: 'open', offenseId: 'a', offenseName: 'A', defenseId: 'b', defenseName: 'B', isRight: i % 2 === 0 || i >= 15, at: '' }))
  expect(lately(reps)).toMatchObject({ right: 8, before: 5 })
  expect(lately(reps.slice(0, 12)).before).toBeUndefined()
  expect(longestRun([true, true, false, true])).toBe(2)
})

test('a blitz comes from where the extra rusher lines up', () => {
  const sides = Object.fromEntries(playsFor(11, [], 'college').filter(({ category }) => category === 'defense').map((option) => [option.name, blitzSide(option)]))
  expect(sides).toMatchObject({ 'Sam Edge Blitz': 'right', 'Nickel Corner Blitz': 'left', 'Double A-Gap Blitz': 'middle', 'Cover 3': 'none' })
  // A linebacker is the fourth rusher here, which isn't a blitz.
  expect(sides['3-4 Cover 3']).toBe('none')
  // From both sides, so there's no one answer.
  expect(sides['3-4 Edge Blitz']).toBeUndefined()
})

test('a defender sees a run going the other way', () => {
  const book = playsFor(11, [])
  const toss = book.find(({ name }) => name === 'Trips Left Sweep')!
  const rep = makeRep('run-way', toss, play('cover-3'))!
  expect([rep.viewer.group, rep.answer]).toEqual(['DL', 'right'])
  expect(judgeChoice(rep, 'right', 1).text).toBe('Trips Left Sweep went to your right.')
})

test('naming a route is about one receiver, seen by the closest defensive back', () => {
  const rep = makeRep('route', play('slant'), play('cover-3'), () => 0)!
  expect([rep.viewer.group, rep.target!.side, rep.choices!.length]).toEqual(['DB', 'offense', 3])
  expect(rep.choices).toContain(rep.answer)
  expect(judgeLate(rep).text).toMatch(/^\w+ ran an? .+ in Slant\.$/)
})

test.each(FORMATS)('every live drill that’s on in $name mixes up its answers', ({ id, league }) => {
  const book = playsFor(league.playersPerSide, [], id)
  const random = seeded()
  for (const kind of [...DRILLS_ON.offense, ...DRILLS_ON.defense]) {
    const { offense, defense } = playsForDrill(kind, book)
    if (offense.length === 0 || defense.length === 0) continue
    const answers = Array.from({ length: 24 }, () => nextRep(kind, book, { random })!).map(({ answer }) => answer)
    if (kind === 'open') continue
    const counts = [...new Set(answers)].map((answer) => answers.filter((other) => other === answer).length)
    expect([kind, counts.length > 1, Math.max(...counts) < 20]).toEqual([kind, true, true])
    if (CHOICES[kind]) expect(CHOICES[kind].map(({ value }) => value)).toEqual(expect.arrayContaining([...new Set(answers)]))
  }
})
