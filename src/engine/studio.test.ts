import { describe, expect, test } from 'vitest'
import { formationsFor, lineUpIn } from '../data/formations'
import { looksFor } from '../data/starters'
import { draftSchema, type Draft, type DraftPlayer } from '../types/draft'
import { myFormationSchema, myRouteSchema } from '../types/library'
import { playSchema } from '../types/play'
import { COVERAGES, coverageCalled, coveragesFor, isSent, pressuresFor, runCoverage, runPressure } from './coverages'
import { draftToPlay, isRushing, newDraft, playToDraft } from './draft'
import { editorReducer, startEditing } from './editor'
import { runGauntlet } from './gauntlet'
import { jobOf } from './jobs'
import { FORMATS } from './league'
import { formationFits, lineUpMine, routeFor, toFormation, toRoute } from './library'
import { positionAt, waitOf } from './motion'
import { routeName } from './routeName'
import { zonesOf } from './zones'

const kinds = FORMATS.map(({ id, name, league }) => ({
  name,
  kind: { teamSize: league.playersPerSide, fieldWidth: league.fieldWidth, format: league.playersPerSide === 11 ? undefined : id },
}))
const draftOf = (players: DraftPlayer[], extra: Partial<Draft> = {}): Draft => ({ ...newDraft('custom-1', undefined, 'defense'), players, ...extra })

describe.each(kinds)('defense calls in $name', ({ kind }) => {
  const fronts = formationsFor('defense', kind).map((formation) => ({ name: formation.name, players: lineUpIn([], formation, kind.fieldWidth) }))

  test('every coverage gives everyone a job, with the right number deep', () => {
    for (const { players, name } of fronts) {
      for (const call of coveragesFor(players, kind.fieldWidth)) {
        const next = runCoverage(players, call, kind.fieldWidth)
        expect(coverageCalled(next, kind.fieldWidth), `${name} ${call.name}`).toBe(call)
        expect(next.filter(isRushing).map(({ id }) => id)).toEqual(players.filter(isRushing).map(({ id }) => id))
        const play = draftToPlay(draftOf(next, kind))
        expect(playSchema.safeParse(play).error).toBeUndefined()
        expect(zonesOf(play).filter(({ kind: depth }) => depth === 'deep')).toHaveLength(call.deep)
      }
    }
  })

  test('a blitz sends only who it says, and the rest keep the coverage', () => {
    for (const { players } of fronts) {
      const call = coveragesFor(players, kind.fieldWidth).find(({ name }) => name === 'Cover 2')
      if (!call) continue
      const covered = runCoverage(players, call, kind.fieldWidth)
      for (const pressure of pressuresFor(covered, kind.fieldWidth)) {
        const next = runPressure(covered, pressure, kind.fieldWidth)
        expect(isSent(next, pressure), pressure.name).toBe(true)
        const left = next.filter((player) => !isRushing(player)).length
        if (left > call.deep) expect(coverageCalled(next, kind.fieldWidth)).toBe(call)
        expect(isSent(runPressure(next, pressuresFor(next, kind.fieldWidth)[0], kind.fieldWidth), { name: '', about: '', ids: [] })).toBe(true)
      }
    }
  })
})

test('safeties go deep before cornerbacks do', () => {
  const players = lineUpIn([], formationsFor('defense', { teamSize: 11 }).find(({ name }) => name === '4-3 Cover 3')!)
  const next = runCoverage(players, COVERAGES.find(({ name }) => name === 'Cover 2')!)
  expect(next.filter(({ job, zone }) => job === 'zone' && zone!.y >= 10).map(({ label }) => label).sort()).toEqual(['FS', 'SS'])
})

test('every kind of football has some coverages to pick', () => {
  for (const { kind } of kinds) {
    const [first] = formationsFor('defense', kind)
    expect(coveragesFor(lineUpIn([], first, kind.fieldWidth), kind.fieldWidth).length).toBeGreaterThanOrEqual(3)
  }
  expect(COVERAGES).toHaveLength(13)
})

const eleven = { teamSize: 11, fieldWidth: 53.3 }
const shotgun = lineUpIn([], formationsFor('offense', eleven).find(({ name }) => name === 'Shotgun')!)
const x = shotgun.find(({ label }) => label === 'X')!
const post = { ...x, points: [{ x: x.start.x, y: 10 }, { x: x.start.x + 6, y: 20 }] }
const withX = (player: DraftPlayer) => shotgun.map((other) => (other.id === x.id ? player : other))

describe('waiting before a route', () => {
  const play = draftToPlay(draftOf(withX({ ...post, wait: 1 }), { category: 'offense' }))
  const runner = play.players.find(({ id }) => id === x.id)!

  test('stands still, then runs the same route', () => {
    expect(playSchema.safeParse(play).error).toBeUndefined()
    expect(positionAt(runner, 0.9)).toMatchObject(x.start)
    expect(positionAt(runner, 1.5).y).toBeGreaterThan(x.start.y + 2)
    expect(waitOf(runner)).toBe(1)
    expect(routeName(runner)).toBe('Post')
    expect(jobOf(runner, play)).toMatch(/^Wait 1 second\. Post route\./)
  })

  test('a copy keeps it, and it still runs against every defense', () => {
    const copy = playToDraft(play, 'copy').players.find(({ label }) => label === 'X')!
    expect(copy).toMatchObject({ wait: 1, speed: 'normal', points: post.points })
    expect(runGauntlet(play, looksFor('defense', eleven)).length).toBeGreaterThan(0)
  })

  test('waiting with nowhere to go does nothing', () => {
    const still = draftToPlay(draftOf(withX({ ...x, wait: 1 }))).players.find(({ id }) => id === x.id)!
    expect(still.path).toEqual([])
  })
})

describe('saved formations and routes', () => {
  test('a formation comes back the same, and only where it fits', () => {
    const saved = toFormation(withX(post), 'offense', eleven, 'f1', 'Mine')
    expect(myFormationSchema.safeParse(saved).success).toBe(true)
    const back = lineUpMine([], saved)
    expect(back.map(({ label, start }) => ({ label, start }))).toEqual(shotgun.map(({ label, start }) => ({ label, start })))
    expect(back.every(({ points }) => points.length === 0)).toBe(true)
    expect(formationFits(saved, 'offense', eleven)).toBe(true)
    expect(formationFits(saved, 'defense', eleven)).toBe(false)
    expect(formationFits(saved, 'offense', { teamSize: 5, fieldWidth: 30 })).toBe(false)
  })

  test('a route turns around for the other side, curves too', () => {
    const curved = { ...post, points: [post.points[0], { ...post.points[1], bend: { x: x.start.x + 1, y: 16 }, round: true }] }
    const saved = toRoute(curved, 53.3, 'r1', 'Mine')
    expect(myRouteSchema.safeParse(saved).success).toBe(true)
    expect(routeFor(saved, x.start, 53.3)).toEqual(curved.points)
    const start = { x: 45, y: -1 }
    expect(routeFor(saved, start, 53.3)[1]).toEqual({ x: 39, y: 20, bend: { x: 44, y: 16 }, round: true })
    expect(routeFor(saved, { x: 45, y: -2 }, 53.3)[0]).toEqual({ x: 45, y: 10 })
    const right = toRoute({ start, points: routeFor(saved, start, 53.3) }, 53.3, 'r2', 'Right')
    expect(routeFor(right, x.start, 53.3)).toEqual(curved.points)
  })
})

describe('notes and when to call it', () => {
  const notes = [{ id: 'n1', x: 10, y: 12, text: 'Watch the safety' }]

  test('are saved, shown on the play and copied', () => {
    const draft = draftOf(withX(post), { notes: [...notes, { id: 'n2', x: 5, y: 5, text: ' ' }], goodOn: ['long'] })
    expect(draftSchema.parse(JSON.parse(JSON.stringify(draft))).notes).toEqual(draft.notes)
    const play = draftToPlay(draft)
    expect(play.notes).toEqual(notes)
    expect(play.goodOn).toEqual(['long'])
    expect(playToDraft(play, 'copy')).toMatchObject({ notes, goodOn: ['long'] })
  })

  test('undo brings a note back, and flipping turns it too', () => {
    const state = startEditing(draftOf(shotgun, { notes }))
    const gone = editorReducer(state, { type: 'setNotes', notes: [] })
    expect(editorReducer(gone, { type: 'undo' }).draft.notes).toEqual(notes)
    const flipped = editorReducer(state, { type: 'flip' })
    expect(flipped.draft.notes![0].x).toBeCloseTo(43.3)
    expect(editorReducer(flipped, { type: 'undo' }).draft.notes).toEqual(notes)
  })
})
