import { expect, test } from 'vitest'
import { formationsFor, lineUpIn } from '../data/formations'
import { plays } from '../data/plays'
import { looksFor, startersFor } from '../data/starters'
import type { DraftPlayer } from '../types/draft'
import { conceptsFor, runConcept } from './concepts'
import { draftToPlay, newDraft } from './draft'
import { explain } from './explain'
import { describeOutcome, FAST_RUSH, matchUp, rehearse } from './matchup'
import { canGetPass, isQuick, passOrder, pickHot, quickest, setOrder } from './reads'

const eleven = { teamSize: 11, fieldWidth: 53.3 }
const shotgun = lineUpIn([], formationsFor('offense', eleven).find(({ name }) => name === 'Shotgun')!)
const called = runConcept(shotgun, conceptsFor(shotgun).find(({ name }) => name === 'Four Verts')!)
const blank = called.map((player) => ({ ...player, read: undefined, hot: false }))
const receivers = blank.filter((player) => canGetPass(player, 11))
const playOf = (players: DraftPlayer[]) => draftToPlay({ ...newDraft('custom-1'), players })
const readsNow = (players: DraftPlayer[]) => passOrder(players, 11).reads.map(({ id }) => id)

test('the pass order has no gaps, and moving someone changes who is first', () => {
  const [a, b, c] = receivers.map(({ id }) => id)
  const set = setOrder(blank, [a, b, c])
  expect(readsNow(set)).toEqual([a, b, c])
  expect(readsNow(setOrder(set, [c, a, b]))).toEqual([c, a, b])
  const without = setOrder(set, [a, c])
  expect(without.find(({ id }) => id === c)?.read).toBe(2)
  expect(playOf(without).reads).toEqual([a, c])
})

test('there is one hot route, and picking it again turns it off', () => {
  const [a, b] = receivers.map(({ id }) => id)
  const hot = pickHot(pickHot(blank, a), b)
  expect(hot.filter((player) => player.hot).map(({ id }) => id)).toEqual([b])
  expect(pickHot(hot, b).some((player) => player.hot)).toBe(false)
})

test('the quickest route is a short one', () => {
  const quick = quickest(blank, 11)
  expect(quick && isQuick(quick)).toBe(true)
  expect(Math.max(...quick!.points.map(({ y }) => y))).toBe(Math.min(...receivers.map(({ points }) => Math.max(...points.map(({ y }) => y)))))
})

test('nobody runs the hot route unless the rush is fast', () => {
  const offense = [...plays, ...startersFor(7, 'flag-7')].filter(({ category }) => category === 'offense')
  let forced = 0
  for (const play of offense) {
    const size = play.players.filter(({ side }) => side === 'offense').length
    const kind = size === 11 ? eleven : { teamSize: 7, fieldWidth: 40, format: 'flag-7' as const }
    for (const receiver of play.players.filter(({ group, path, pathType }) => group === 'WR' && path.length > 0 && pathType !== 'block').slice(0, 1)) {
      for (const defense of looksFor('defense', kind).filter((_, i) => i % 3 === 1 || size === 7)) {
        const hot = { ...play, hotReceiver: receiver.id }
        const { pass } = matchUp(hot, defense)
        if (!pass?.isHot) continue
        forced++
        const rush = rehearse(hot, defense)
        // Some plays are over before the rush would get there.
        if (rush.isSack) expect(rush.limit).toBeLessThanOrEqual(FAST_RUSH)
        expect(pass.receiver.id.replace('vs-', '')).toBe(receiver.id)
        expect(pass.time).toBeLessThan(rush.limit)
      }
    }
  }
  expect(forced).toBeGreaterThan(10)
})

test('a fast rush never sacks him when the hot route is a quick one', () => {
  const quick = pickHot(blank, quickest(blank, 11)!.id)
  const seen = new Set<string>()
  for (const defense of [...plays.filter(({ category }) => category === 'defense'), ...looksFor('defense', eleven)]) {
    const { outcome, pass, ball } = matchUp(playOf(quick), defense)
    seen.add(outcome!.type)
    expect([defense.name, outcome?.type === 'sack' && outcome.time <= FAST_RUSH]).toEqual([defense.name, false])
    if (!pass?.isMissed) continue
    // It falls where it was thrown, instead of going with the receiver.
    const end = ball!.path.at(-1)!
    expect(Math.hypot(end.x - pass.to.x, end.y - pass.to.y)).toBeLessThan(1)
    expect(describeOutcome(outcome!, 'A', 'B')).toMatch(/hot route, but a defender is right there/)
  }
  expect(seen.has('open')).toBe(true)
})

test('with time to throw, the first open one in the order gets it', () => {
  const calm = looksFor('defense', eleven).filter(({ name }) => /Cover 3/.test(name))
  let first = 0
  for (const receiver of receivers) {
    const others = receivers.filter((other) => other !== receiver).map(({ id }) => id)
    for (const defense of calm) {
      const { pass } = matchUp(playOf(setOrder(blank, [receiver.id, ...others])), defense)
      if (pass?.read === 1) first++
      if (pass?.read) expect(pass.receiver.id).toBe([receiver.id, ...others][pass.read - 1])
    }
  }
  expect(first).toBeGreaterThan(0)
})

test('it says why the ball went there', () => {
  const receiver = plays.flatMap(({ players }) => players).find(({ label }) => label === 'X')!
  const open = { type: 'open' as const, receiver, yards: 4, space: 3 }
  expect(describeOutcome({ ...open, isHot: true }, 'A', 'B')).toBe('The rush is fast, so the ball goes to the hot route. X is open 4 yards deep, with 3 yards of room.')
  expect(describeOutcome({ ...open, read: 2 }, 'A', 'B')).toBe('X, the 2nd look, is open 4 yards deep, with 3 yards of room.')
  const [quarterback] = explain(playOf(pickHot(blank, quickest(blank, 11)!.id)))
  expect(quarterback.text).toMatch(/If the rush comes fast, don’t wait\. Throw the hot route to/)
})
