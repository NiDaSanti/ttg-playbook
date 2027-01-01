import { expect, test } from 'vitest'
import { formationsFor, lineUpIn } from '../data/formations'
import { plays } from '../data/plays'
import { looksFor, startersFor } from '../data/starters'
import type { DraftPlayer } from '../types/draft'
import { playSchema } from '../types/play'
import { conceptsFor, runConcept } from './concepts'
import { draftToPlay, newDraft, playToDraft } from './draft'
import { explain } from './explain'
import { describeOutcome, FAST_RUSH, isRun, matchUp, offenseWins, rehearse, runAlone } from './matchup'
import { canGetPass, isQuick, passOrder, pickHot, pickTarget, quickest, setOrder, targetOf } from './reads'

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

const [firstOne, ...others] = receivers
const picked = pickTarget(called, firstOne.id)
const defenses = plays.filter(({ category, teamSize }) => category === 'defense' && teamSize === 11)

test('the pass is meant for one player at a time', () => {
  expect(targetOf(picked, 11)?.id).toBe(firstOne.id)
  const changed = pickTarget(picked, others[0].id)
  expect(changed.filter(({ target }) => target).map(({ id }) => id)).toEqual([others[0].id])
  expect(targetOf(pickTarget(changed), 11)).toBeUndefined()
})

test('the pass goes to the one picked against every defense, or it’s a sack', () => {
  for (const { id } of receivers) {
    const play = playOf(pickTarget(called, id))
    for (const defense of defenses) {
      const { pass, ball, outcome } = matchUp(play, defense)
      if (outcome?.type === 'sack' || outcome?.type === 'stopped') continue
      expect(pass?.receiver.id, defense.name).toBe(id)
      expect(ball, defense.name).toBeDefined()
      expect(outcome?.type, defense.name).toBe(pass?.isMissed ? 'covered' : 'open')
      expect(describeOutcome(outcome!, 'A', 'B')).toContain(`The pass goes to ${pass!.receiver.label}`)
    }
  }
})

test('picking who gets the pass keeps the order and the hot route for later', () => {
  const ordered = pickHot(setOrder(called, others.map(({ id }) => id)), others[0].id)
  const play = playOf(pickTarget(ordered, firstOne.id))
  expect(play).toMatchObject({ passTo: firstOne.id, reads: [firstOne.id] })
  expect(play.hotReceiver).toBeUndefined()
  const back = playOf(pickTarget(pickTarget(ordered, firstOne.id)))
  expect(back.passTo).toBeUndefined()
  expect(back.hotReceiver).toBe(others[0].id)
  expect(back.reads).toEqual(others.map(({ id }) => id))
})

test('who gets the pass is still there after saving and opening the play again', () => {
  const play = playSchema.parse(JSON.parse(JSON.stringify(playOf(picked))))
  expect(targetOf(playToDraft(play, 'custom-2').players, 11)?.id).toBe(firstOne.id)
})

test('a player who blocks, or a play with a runner, has no one picked for the pass', () => {
  expect(targetOf(picked.map((player) => (player.target ? { ...player, pathType: 'block' as const } : player)), 11)).toBeUndefined()
  const run = picked.map((player) => (player.group === 'RB' ? { ...player, carries: true } : player))
  expect(targetOf(run, 11)).toBeUndefined()
  expect(playOf(run).passTo).toBeUndefined()
})

test('a pass meant for the back is a pass, even when nobody else runs a route', () => {
  const back = called.find(({ group }) => group === 'RB')!
  const route = { ...back, pathType: 'route' as const, points: [{ x: back.start.x + 6, y: back.start.y + 1 }, { x: back.start.x + 10, y: 3 }] }
  const alone = called.map((player) => (player.id === back.id ? route : ['WR', 'TE'].includes(player.group) ? { ...player, points: [] } : player))
  expect(runAlone(playOf(pickTarget(alone, back.id)))?.pass?.receiver.id).toBe(back.id)
})

test('the ball flies with nobody on defense, to the one picked or else the first look', () => {
  for (const { id } of receivers) {
    const run = runAlone(playOf(pickTarget(called, id)))
    expect(run?.pass?.receiver.id).toBe(id)
    expect(run?.pass?.isMissed).toBeUndefined()
    expect(run?.ball).toBeDefined()
  }
  for (const { id } of receivers) {
    const order = [id, ...receivers.filter((other) => other.id !== id).map((other) => other.id)]
    expect(runAlone(playOf(setOrder(called, order)))?.pass?.receiver.id).toBe(id)
  }
  expect(runAlone(playOf(called))?.pass).toBeDefined()
  // A run has nobody to throw to.
  expect(runAlone(plays.find(({ id }) => id === 'power')!)).toBeUndefined()
})

test('a pass play always shows a throw that lands, unless the rush gets there first', () => {
  const passes = [...plays, ...startersFor(11)].filter((play) => play.category === 'offense' && !isRun(play))
  let knockedDown = 0
  for (const play of passes) {
    for (const defense of [...defenses, ...looksFor('defense', eleven)]) {
      const { pass, ball, outcome } = matchUp(play, defense)
      const name = `${play.name} against ${defense.name}`
      if (outcome?.type === 'sack' || outcome?.type === 'stopped') continue
      expect(pass, name).toBeDefined()
      expect(ball!.path.at(-1)!.time, name).toBeGreaterThanOrEqual(pass!.arrives)
      expect(outcome?.type, name).toBe(pass!.isMissed ? 'covered' : 'open')
      if (outcome?.type === 'covered' && outcome.tried) {
        knockedDown++
        expect(describeOutcome(outcome, 'A', 'B')).toBe(`Nobody gets open. The ball goes to ${outcome.tried.label}, ${outcome.taker ? `but ${outcome.taker.label} gets in front and picks it off` : 'and a defender knocks it down'}.`)
      }
    }
  }
  expect(knockedDown).toBeGreaterThan(0)
})

test('no throw leaves before the receiver has made his cut, unless it’s the hot route', () => {
  const corner = plays.find(({ id }) => id === 'pistol-smash')!
  for (const defense of defenses) {
    const { pass } = matchUp(corner, defense)
    if (!pass || pass.isHot || pass.receiver.label !== 'H') continue
    expect(pass.arrives, defense.name).toBeGreaterThanOrEqual(pass.receiver.path[0].time)
  }
})

test('the results look like football: about the right sacks and interceptions, and no sure things', () => {
  const passes = [...plays, ...startersFor(11)].filter((play) => play.category === 'offense' && !isRun(play))
  const runs = passes.flatMap((play) => [...defenses, ...looksFor('defense', eleven)].map((defense) => matchUp(play, defense))).filter(({ outcome }) => outcome && outcome.type !== 'stopped')
  const share = (test: (run: (typeof runs)[number]) => boolean) => runs.filter(test).length / runs.length
  const works = share(({ outcome }) => offenseWins(outcome!))
  expect(works).toBeGreaterThan(0.45)
  expect(works).toBeLessThan(0.7)
  const sacks = share(({ outcome }) => outcome!.type === 'sack')
  expect(sacks).toBeGreaterThan(0.03)
  expect(sacks).toBeLessThan(0.1)
  const picks = runs.filter(({ pass }) => pass?.taker)
  expect(picks.length).toBeGreaterThan(0)
  expect(picks.length / runs.length).toBeLessThan(0.03)
  for (const { play, pass, ball, outcome } of picks) {
    // The ball ends up with a defender who's really in the play.
    const taker = play.players.find(({ id }) => id === pass!.taker!.id)!
    expect(taker.side).toBe('defense')
    const [end, spot] = [ball!.path.at(-1)!, taker.path.at(-1)!]
    expect(Math.hypot(end.x - spot.x, end.y - spot.y)).toBeLessThan(1.5)
    expect(describeOutcome(outcome!, 'A', 'B')).toContain('picks it off')
  }
})

test('someone who finished the route and is standing there open still gets the ball', () => {
  // Everyone stops after 5 yards, long before the quarterback is done with his drop.
  const short = called.map((player) => (receivers.some(({ id }) => id === player.id) ? { ...player, points: [{ x: player.start.x, y: player.start.y + 5 }] } : { ...player, points: [] }))
  const run = runAlone(playOf(short))
  expect(run?.pass?.isMissed).toBeUndefined()
  expect(run!.ball!.path.at(-1)!.time).toBeGreaterThanOrEqual(run!.pass!.arrives)
})

test('the words tell the quarterback who it goes to', () => {
  expect(JSON.stringify(explain(playOf(picked)))).toContain(`it to ${firstOne.label}`)
})
