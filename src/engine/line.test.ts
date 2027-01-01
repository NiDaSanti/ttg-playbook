import { describe, expect, test } from 'vitest'
import { FORMATIONS, formationsFor, lineUpIn } from '../data/formations'
import { plays } from '../data/plays'
import { startersFor } from '../data/starters'
import type { Play } from '../types/play'
import { CONCEPTS, runConcept } from './concepts'
import { draftToPlay, newDraft, playToDraft, setRead } from './draft'
import { explain, readsOf } from './explain'
import { FORMATS } from './league'
import { describeLine, holdAt, techniquesOf, withLineWork } from './line'
import { LINE_CALLS, lineCallsFor, runLineCall } from './lineCalls'
import { isRun, matchUp } from './matchup'
import { playDuration, positionAt } from './motion'
import { routeName } from './routeName'
import { treesFor } from './routes'

const builtIn = [...plays, ...FORMATS.flatMap(({ id, league }) => startersFor(league.playersPerSide, id))]
const lined = lineUpIn([], FORMATIONS[0])
const defense = lineUpIn([], formationsFor('defense', { teamSize: 11 })[4])
const named = (name: string) => CONCEPTS.find((concept) => concept.name === name)!
const passPlay = draftToPlay({ ...newDraft('pass'), players: runConcept(lined, named('Slants')) })
const defensePlay = draftToPlay({ ...newDraft('defense', undefined, 'defense'), players: defense })
const lineOf = (play: Play) => play.players.filter(({ group }) => group === 'OL')

describe('the lines', () => {
  test('pass blockers kick back into a pocket, tackles the deepest', () => {
    const [tackle, , center] = lineOf(withLineWork(passPlay, false))
    const [far, near] = [positionAt(tackle, 2), positionAt(center, 2)]
    expect(far.y).toBeLessThan(near.y)
    expect(near.y).toBeLessThan(center.start.y)
    expect(far.x).toBeLessThan(tackle.start.x)
  })

  test('a defense on its own rushes instead of standing still', () => {
    const working = withLineWork(defensePlay, false)
    expect(playDuration(working)).toBeGreaterThan(1)
    for (const player of working.players.filter(({ group }) => group === 'DL')) expect(positionAt(player, 3).y).toBeLessThan(-1)
  })

  test('a line the coach drew is left alone', () => {
    const drawn = runLineCall(lined, LINE_CALLS.find(({ name }) => name === 'Zone left')!)
    const play = draftToPlay({ ...newDraft('a'), players: drawn })
    expect(lineOf(withLineWork(play, false))).toEqual(lineOf(play))
  })

  test('blockers and rushers lock up, face each other and rock together', () => {
    const { play } = matchUp(passPlay, defensePlay)
    const holds = play.players.map((player) => ({ player, ...holdAt(player, play.players, 1.2) }))
    const locked = holds.filter(({ grip }) => grip > 0.5)
    expect(locked.filter(({ player }) => player.group === 'OL').length).toBeGreaterThanOrEqual(3)
    expect(locked.filter(({ player }) => player.group === 'DL').length).toBeGreaterThanOrEqual(3)
    for (const { push } of locked) expect(Math.hypot(push.x, push.y)).toBeLessThan(0.8)
    expect(holds.filter(({ player }) => player.group === 'WR').every(({ grip }) => grip === 0)).toBe(true)
  })

  test('techniques are named for the job', () => {
    const line = (play: Play, run: boolean) => lineOf(play).map(({ id }) => techniquesOf(play, run).get(id))
    expect(line(passPlay, false)).toEqual(['Kick slide', 'Pass set', 'Pass set', 'Pass set', 'Kick slide'])
    const power = draftToPlay({ ...newDraft('a'), players: runLineCall(lined, LINE_CALLS.find(({ name }) => name === 'Power right')!) })
    expect(line(power, true)).toEqual(['Drive block', 'Pull', 'Down block', 'Down block', 'Down block'])
    expect(describeLine(power, true)).toMatch(/^G pulls right/)
  })

  test('a slide is explained as a slide', () => {
    const play = draftToPlay({ ...newDraft('a'), players: runLineCall(runConcept(lined, named('Slants')), LINE_CALLS.find(({ name }) => name === 'Slide left')!) })
    expect(describeLine(play, false)).toMatch(/slides left/)
  })

  test('every line call works for every line', () => {
    for (const { league, id } of FORMATS) {
      const kind = { teamSize: league.playersPerSide, format: id }
      for (const side of ['offense', 'defense'] as const) {
        for (const formation of formationsFor(side, kind)) {
          const players = lineUpIn([], formation, league.fieldWidth)
          for (const call of lineCallsFor(players, side)) {
            const after = runLineCall(players, call, league.fieldWidth)
            expect(after.filter((player, i) => player !== players[i]).length).toBeGreaterThan(1)
          }
        }
      }
    }
  })
})

test('every one-tap route is called by its own name', () => {
  for (const group of ['X', 'Z']) {
    const player = lined.find(({ label }) => label === group)!
    for (const { name, points, pathType } of treesFor(player).find(({ title }) => title === 'Routes')!.presets) {
      const path = [player.start, ...points].map((at, time) => ({ ...at, time }))
      // The sideline cuts an outside route short, and then it can look like another.
      if (points.some(({ x }) => x <= 1 || x >= 52.3)) continue
      expect(routeName({ ...player, path, pathType })).toBe(name)
    }
  }
})

describe('reads', () => {
  test('are followed in order when they’re open', () => {
    const receivers = passPlay.players.filter(({ group }) => group === 'WR')
    // Three deep and a heavy front leave all of them some room.
    const soft = formationsFor('defense', { teamSize: 11 }).find(({ name }) => name === '5-2 Cover 3')!
    const against = draftToPlay({ ...newDraft('defense', undefined, 'defense'), players: lineUpIn([], soft) })
    const first = receivers.map(({ id }) => matchUp({ ...passPlay, reads: [id] }, against).pass?.receiver.id)
    expect(first).toEqual(receivers.map(({ id }) => id))
  })

  test('two players never share one', () => {
    const [a, b] = lined
    const one = setRead(lined, a.id, 1)
    const both = setRead(setRead(one, b.id, 2), b.id, 1)
    expect(both.filter(({ read }) => read).map(({ id, read }) => [id, read])).toEqual([[a.id, 2], [b.id, 1]])
  })

  test('come along in a copy, and so does motion', () => {
    expect(draftToPlay(playToDraft(passPlay, 'copy')).reads).toHaveLength(passPlay.reads!.length)
    const jet = draftToPlay({ ...newDraft('jet'), players: runConcept(lined, named('Jet Sweep')) })
    const copy = draftToPlay(playToDraft(jet, 'copy'))
    expect(copy.players.filter(({ motion }) => motion)).toHaveLength(1)
    expect(copy.players.find(({ motion }) => motion)!.motion).toEqual(jet.players.find(({ motion }) => motion)!.motion)
  })
})

test('a route can change when the defender is up close, or off', () => {
  const x = passPlay.players.find(({ label }) => label === 'X')!
  const withOption = (when: 'press' | 'off'): Play => ({
    ...passPlay,
    players: passPlay.players.map((player) => (player === x ? { ...x, option: { when, path: [{ ...x.start, time: 0 }, { x: x.start.x, y: 20, time: 3 }] } } : player)),
  })
  const at = (y: number): Play => ({
    ...defensePlay,
    players: defensePlay.players.map((player) => (player.label === 'C' ? { ...player, start: { ...player.start, y } } : player)),
  })
  const took = (when: 'press' | 'off', y: number) => matchUp(withOption(when), at(y)).optioned?.length
  expect([took('press', 2), took('press', 7), took('off', 2), took('off', 7)]).toEqual([1, 0, 0, 1])
})

test('every built-in play is explained, and every pass has reads', () => {
  for (const play of builtIn) {
    const parts = explain(play)
    expect([play.id, parts.length >= 2]).toEqual([play.id, true])
    for (const { text } of parts) {
      expect([play.id, text.length > 20]).toEqual([play.id, true])
      expect([play.id, /undefined|NaN| {2}|\.\./.test(text)]).toEqual([play.id, false])
    }
    if (play.category === 'offense' && !isRun(play)) expect([play.id, readsOf(play).length >= 1]).toEqual([play.id, true])
  }
})
