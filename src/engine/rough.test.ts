import { expect, test } from 'vitest'
import { playsFor } from '../data/book'
import { draftSchema, type Draft } from '../types/draft'
import { draftToPlay, playToDraft } from './draft'
import { nextRep } from './drill'
import { explain } from './explain'
import { jobOf } from './jobs'
import { FORMATS } from './league'
import { withLineWork } from './line'
import { matchEveryone } from './matchmaking'
import { isRun, matchUp, runSpecial } from './matchup'
import { questionsFor } from './quiz'
import { problemsIn } from './rules'

// Plays nobody would draw, to find what breaks. The same ones every time, so a failure can be
// run again.
function dice(seed: number) {
  const next = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const one = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)]
  const maybe = <T>(chance: number, make: () => T) => (next() < chance ? make() : undefined)
  // The edges come up a lot, since that's where things break.
  const between = (low: number, high: number) => (next() < 0.15 ? one([low, high]) : low + next() * (high - low))
  return { next, one, maybe, between }
}

function nonsense(seed: number): Draft {
  const { next, one, maybe, between } = dice(seed)
  const spot = () => ({ x: between(0, 53.3), y: between(-15, 40) })
  const spots = () => Array.from({ length: one([0, 0, 1, 2, 6, 15]) }, () => ({ ...spot(), bend: maybe(0.2, spot) }))
  const someone = () => `p${Math.floor(next() * 25)}`
  const kind = () => one(['route', 'block'])
  return draftSchema.parse({
    id: 'custom-1',
    name: '',
    category: one(['offense', 'defense', 'special-teams']),
    teamSize: one([4, 5, 7, 8, 11]),
    fieldWidth: one([20, 30, 53.3]),
    format: one([undefined, 'nonsense', '__proto__', ...FORMATS.map(({ id }) => id)]),
    players: Array.from({ length: one([0, 1, 5, 11, 22, 24]) }, (_, i) => ({
      id: next() < 0.03 ? 'p0' : `p${i}`,
      label: one(['', 'X', '🏈']),
      side: one(['offense', 'defense']),
      group: one(['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB']),
      start: next() < 0.2 ? { x: 26, y: 0 } : spot(),
      points: spots(),
      pathType: kind(),
      speed: one(['slow', 'normal', 'fast']),
      hot: next() < 0.2,
      job: maybe(0.6, () => one(['rush', 'man', 'zone'])),
      zone: maybe(0.5, spot),
      takes: maybe(0.3, () => ({ id: someone(), label: 'Z', group: 'WR', across: next(), name: 'x' })),
      motion: maybe(0.2, () => ({ ...spot(), fast: next() < 0.5 })),
      option: maybe(0.2, () => ({ when: one(['man', 'blitz', 'other']), read: '', points: spots(), pathType: kind() })),
      read: maybe(0.3, () => one([1, 2, 5])),
      target: maybe(0.1, () => true),
      carries: maybe(0.15, () => true),
      gets: maybe(0.2, () => [{ order: one([1, 4]), how: one(['hand', 'pitch', 'fake']) }]),
    })),
    kick: maybe(0.4, () => ({ type: one(['kickoff', 'onside', 'punt', 'field-goal']), side: one(['offense', 'defense']), by: someone(), returner: someone(), to: spot() })),
  })
}

test('nonsense plays never crash anything, or come out as nonsense numbers and words', () => {
  const foes = playsFor(11, [], 'college')
  for (let seed = 1; seed <= 50; seed++) {
    const draft = nonsense(seed)
    const play = draftToPlay(draft)
    const foe = foes.find(({ category }) => category === (play.category === 'offense' ? 'defense' : 'offense'))!
    const all = [
      problemsIn(draft),
      explain(play),
      withLineWork(play, isRun(play)),
      play.players.map((player) => [jobOf(player, play), questionsFor(player, play)]),
      matchEveryone(draft.players, draft),
      play.category === 'special-teams' ? runSpecial(play) : matchUp(play, foe),
    ]
    const text = JSON.stringify(all, (_, value) => (Number.isNaN(value) ? 'NaN' : value))
    expect(text, `seed ${seed}`).not.toMatch(/NaN|undefined/)
  }
})

test('a player saved twice by mistake is only on the field once', () => {
  const draft = playToDraft(playsFor(11, [], 'college')[0], 'custom-1')
  const play = draftToPlay({ ...draft, players: [...draft.players, draft.players[0]] })
  expect(play.players).toHaveLength(draft.players.length)
})

test('when nobody can get open, practice gives up instead of trying the same thing again and again', () => {
  const plays = playsFor(11, [], 'college')
  const slant = plays.find(({ id }) => id === 'slant')!
  // Drawn to take everyone away, so there's no throw to find.
  const stopper = { ...plays.find(({ id }) => id === 'cover-3')!, beats: 'slant' }
  let looks = 0
  const watched = new Proxy(stopper, { get: (play, name) => (name === 'beats' && looks++, Reflect.get(play, name)) })
  expect(nextRep('open', [slant, watched])).toBeUndefined()
  expect(looks).toBeLessThan(5)
})
