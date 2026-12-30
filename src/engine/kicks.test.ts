import { describe, expect, test } from 'vitest'
import { bookOf } from '../data/book'
import { SPECIALS, setUp, specialDraft, specialsFor } from '../data/specials'
import { startersFor } from '../data/starters'
import { tracksOf } from '../components/Stage/tracks'
import { draftSchema } from '../types/draft'
import { playSchema } from '../types/play'
import { draftToPlay, newDraft, playToDraft } from './draft'
import { editorReducer, startEditing } from './editor'
import { explain } from './explain'
import { jobsOf } from './jobs'
import { FORMATS } from './league'
import { runSpecial } from './matchup'

const kinds = FORMATS.map(({ id, league }) => ({ id, kind: { teamSize: league.playersPerSide, fieldWidth: league.fieldWidth, format: id } }))
const all = kinds.flatMap(({ id, kind }) => specialsFor(kind).map((special) => ({ id, kind, special, play: draftToPlay(specialDraft(special, kind, 'a')) })))
const pro = kinds.find(({ id }) => id === 'pro')!.kind
const named = (name: string) => specialDraft(SPECIALS.find((special) => special.name === name)!, pro, 'a')

describe.each(kinds.filter(({ kind }) => specialsFor(kind).length > 0))('special teams in $id', ({ id, kind }) => {
  const ours = all.filter((one) => one.id === id)

  test('both teams are on the field, with room between players', () => {
    for (const { special, play } of ours) {
      expect(playSchema.safeParse(play).error).toBeUndefined()
      for (const side of ['offense', 'defense'] as const) {
        const team = play.players.filter((player) => player.side === side)
        expect([special.name, side, team.length]).toEqual([special.name, side, kind.teamSize])
      }
      for (const [i, a] of play.players.entries()) {
        for (const b of play.players.slice(i + 1)) {
          expect([special.name, a.label, b.label, Math.hypot(a.start.x - b.start.x, a.start.y - b.start.y) >= 1.4]).toEqual([special.name, a.label, b.label, true])
        }
      }
    }
  })

  test('a block gets there, and a normal kick gets away', () => {
    for (const { special, play } of ours) {
      const { outcome } = runSpecial(play)!
      if (play.kick) expect([special.name, outcome?.type === 'kick' && outcome.result === 'blocked']).toEqual([special.name, special.name.endsWith('Block')])
      else expect([special.name, outcome && ['run', 'open'].includes(outcome.type)]).toEqual([special.name, true])
    }
  })

  test('everyone has a job, and the page explains both teams', () => {
    for (const { special, play } of ours) {
      expect(explain(play).length).toBeGreaterThanOrEqual(3)
      for (const { text } of [...explain(play), ...jobsOf(play)]) expect([special.name, /undefined|NaN/.test(text), text.length > 5]).toEqual([special.name, false, true])
    }
  })
})

test('flag football has no kicks, and arena football doesn’t punt', () => {
  expect(specialsFor({ teamSize: 5, format: 'flag-5' })).toEqual([])
  expect(specialsFor({ teamSize: 8, format: 'arena' }).some(({ group }) => group === 'Punt')).toBe(false)
  expect(bookOf(startersFor(5), 5, 'flag-5').sections.some(({ category, plays }) => category === 'special-teams' && plays.length > 0)).toBe(false)
})

test('a longer kick is returned farther than a short one with everybody on top of it', () => {
  const punt = named('Punt')
  const backFrom = (y: number) => {
    const outcome = runSpecial(draftToPlay({ ...punt, kick: { ...punt.kick!, to: { x: 26.5, y } } }))!.outcome
    return outcome?.type === 'kick' ? outcome.back! : -1
  }
  expect(backFrom(36)).toBeGreaterThan(backFrom(24))
})

test('a saved kick comes back the same', () => {
  const draft = named('Punt, Right Corner')
  expect(draftSchema.parse(JSON.parse(JSON.stringify(draft))).kick).toEqual(draft.kick)
  const copy = playToDraft(draftToPlay(draft), 'copy')
  const label = (id?: string) => copy.players.find((player) => player.id === id)?.label
  expect([label(copy.kick!.by), label(copy.kick!.returner)]).toEqual(['P', 'PR'])
  expect(copy.players).toHaveLength(22)
})

test('undo takes a kicking play off the field, and the kicker can be deleted', () => {
  const start = startEditing(newDraft('a', undefined, 'special-teams'))
  const { players, kick } = setUp(SPECIALS[0], pro)
  const lined = editorReducer(start, { type: 'setKick', kick, players })
  expect(lined.draft.kick).toEqual(kick)
  expect(editorReducer(lined, { type: 'undo' }).draft).toMatchObject({ players: [], kick: undefined })
  const gone = editorReducer(editorReducer(lined, { type: 'select', id: kick!.by! }), { type: 'removePlayer' })
  expect(gone.draft.kick?.by).toBeUndefined()
  expect(runSpecial(draftToPlay(gone.draft))).toBeUndefined()
})

test('nobody and nothing jumps, in 2D or 3D', () => {
  for (const { special, play } of all.filter(({ id }) => id === 'pro')) {
    const run = runSpecial(play)!
    for (const { label, path, start } of run.play.players) {
      let last = { ...start, time: 0 }
      for (const spot of path) {
        const speed = Math.hypot(spot.x - last.x, spot.y - last.y) / Math.max(0.05, spot.time - last.time)
        expect([special.name, label, speed < 13]).toEqual([special.name, label, true])
        last = spot
      }
    }
    const tracks = tracksOf(run.play, run.ball, run.pass)
    expect([special.name, JSON.stringify(tracks).includes('null')]).toEqual([special.name, false])
  }
})
