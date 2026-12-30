import { describe, expect, test } from 'vitest'
import { formationsFor, lineUpIn } from '../data/formations'
import { looksFor, startersFor } from '../data/starters'
import { draftSchema } from '../types/draft'
import { playSchema, type Position } from '../types/play'
import { areaFrom, giveArea, holdInside, isInside, resize } from './areas'
import { depthOf, setDepth, toggleWing, wingOn } from './backfield'
import { conceptsFor, runConcept } from './concepts'
import { coveragesFor, runCoverage } from './coverages'
import { draftToPlay, flipPlayers, moveZone, newDraft, playToDraft } from './draft'
import { explain } from './explain'
import { LANDMARKS, hasLandmark, sendTo } from './landmarks'
import { FORMATS } from './league'
import { matchUp, offenseWins } from './matchup'
import { FAKES, clearFake, fakeOn, fakersFor, isPlayAction, setPlayAction } from './playAction'
import { zonesOf } from './zones'

const eleven = { teamSize: 11, fieldWidth: 53.3 }
const formation = (side: 'offense' | 'defense', name: string) => lineUpIn([], formationsFor(side, eleven).find((one) => one.name === name)!)
const defense = formation('defense', '4-3 Cover 3')
const shotgun = formation('offense', 'Shotgun')
const mike = defense.find(({ label }) => label === 'M')!
const playOf = (players: typeof defense, category: 'offense' | 'defense' = 'defense') => draftToPlay({ ...newDraft('a', undefined, category), players })

// A finger going around a square, a little at a time.
const square = (left: number, back: number, size: number): Position[] =>
  [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].flatMap(([x, y], i, all) => {
    const [px, py] = all[Math.max(0, i - 1)]
    return [0.25, 0.5, 0.75, 1].map((share) => ({ x: left + (px + (x - px) * share) * size, y: back + (py + (y - py) * share) * size }))
  })

describe('zones drawn by hand', () => {
  const area = areaFrom(square(20, 6, 10))!
  const drawn = giveArea(mike, area)

  test('keep the shape that was traced, and a slip of the finger isn’t one', () => {
    expect(isInside(area, { x: 25, y: 11 })).toBe(true)
    expect(isInside(area, { x: 35, y: 11 })).toBe(false)
    expect(areaFrom(square(20, 6, 1))).toBeUndefined()
    expect(drawn).toMatchObject({ job: 'zone', zone: { x: 25, y: 11 } })
  })

  test('are saved, shown, copied and turned around', () => {
    const play = playOf(defense.map((player) => (player === mike ? { ...drawn, zoneName: 'Robber' } : player)))
    expect(playSchema.safeParse(play).error).toBeUndefined()
    expect(zonesOf(play).find(({ playerId }) => playerId === mike.id)).toMatchObject({ name: 'Robber', outline: area })
    const copy = playToDraft(play, 'copy')
    expect(draftSchema.safeParse(copy).error).toBeUndefined()
    expect(copy.players.find(({ label }) => label === 'M')).toMatchObject({ area, zoneName: 'Robber' })
    const [flipped] = flipPlayers([drawn], 53.3)
    expect(isInside(flipped.area!, { x: 53.3 - 25, y: 11 })).toBe(true)
  })

  test('move and change size as one', () => {
    const moved = moveZone(drawn, { x: 35, y: 11 }, 53.3)
    expect(isInside(moved.area!, { x: 38, y: 11 })).toBe(true)
    expect(isInside(moved.area!, { x: 25, y: 11 })).toBe(false)
    const zone = zonesOf(playOf([drawn]))[0]
    const wider = zonesOf(playOf([resize(drawn, zone, 1.5, 1)]))[0]
    expect(wider.rx).toBeCloseTo(zone.rx * 1.5, 0)
    expect(wider.ry).toBeCloseTo(zone.ry, 0)
  })

  test('the defender never leaves it', () => {
    const { play } = matchUp(startersFor(11).find(({ category }) => category === 'offense')!, playOf(defense.map((player) => (player === mike ? drawn : player))))
    expect(play.players.some(({ area: kept }) => kept)).toBe(true)
    expect(holdInside(area, { x: 50, y: 11 }).x).toBeLessThan(30.5)
  })
})

test('every named zone can be given to a defender, on any field', () => {
  for (const { league } of FORMATS) {
    for (const landmark of LANDMARKS) {
      const sent = sendTo(mike, landmark, league.fieldWidth)
      expect(hasLandmark(sent, landmark, league.fieldWidth)).toBe(true)
      expect(sent.zone!.x).toBeLessThan(league.fieldWidth)
      expect(zonesOf({ ...playOf([sent]), fieldWidth: league.fieldWidth })[0].name).toBe(landmark.name)
    }
  }
})

test('a full defense gets nearly every coverage, and none of them come out the same', () => {
  for (const { name, players } of formationsFor('defense', eleven).map((one) => ({ name: one.name, players: lineUpIn([], one) }))) {
    const calls = coveragesFor(players)
    const seen = new Set(calls.map((call) => JSON.stringify(runCoverage(players, call).map(({ job, zone }) => [job, zone]))))
    expect([name, seen.size]).toEqual([name, calls.length])
  }
  expect(coveragesFor(formation('defense', 'Nickel Cover 2')).length).toBeGreaterThanOrEqual(12)
})

describe('play action', () => {
  const concept = conceptsFor(shotgun).find(({ name }) => name === 'Slants')!
  const slants = runConcept(shotgun, concept, 53.3)
  const back = fakersFor(slants)[0]

  test('every fake keeps the other routes, and can be taken off again', () => {
    for (const fake of FAKES) {
      for (const way of ['left', 'right'] as const) {
        const next = setPlayAction(slants, back.id, fake, way)
        expect(isPlayAction(next)).toBe(true)
        expect(fakeOn(next)).toEqual({ fake, way })
        const receivers = (players: typeof slants) => players.filter(({ group }) => group === 'WR').map(({ points }) => points)
        expect(receivers(next)).toEqual(receivers(slants))
        const play = playOf(next, 'offense')
        expect(playSchema.safeParse(play).error).toBeUndefined()
        expect(play.moves).toEqual([{ to: back.id, how: 'fake' }])
        expect(explain(play).find(({ title }) => title === 'Quarterback')?.text).toContain('Finish the fake')
        expect(isPlayAction(clearFake(next))).toBe(false)
      }
    }
  })

  test('still ends in a pass', () => {
    const play = playOf(setPlayAction(slants, back.id, FAKES[0], 'right'), 'offense')
    for (const look of looksFor('defense', eleven)) expect(matchUp(play, look).outcome?.type).not.toBe('run')
  })
})

describe('changing a formation', () => {
  test('under center, pistol and shotgun', () => {
    for (const { name, players } of formationsFor('offense', eleven).map((one) => ({ name: one.name, players: lineUpIn([], one) }))) {
      const hasBack = players.some(({ group, start }) => group === 'RB' && Math.abs(start.x - 26.65) < 5)
      expect([name, depthOf(setDepth(players, 'under'))]).toEqual([name, 'under'])
      if (hasBack) expect([name, depthOf(setDepth(players, 'pistol'))]).toEqual([name, 'pistol'])
      expect([name, depthOf(setDepth(setDepth(players, 'under'), 'gun'))]).toEqual([name, 'gun'])
    }
  })

  test('a wing on either end, and back out again', () => {
    for (const end of ['left', 'right'] as const) {
      const next = toggleWing(shotgun, end)
      const wing = wingOn(next, end)
      expect(wing).toBeDefined()
      for (const other of next) if (other.id !== wing!.id) expect(Math.hypot(other.start.x - wing!.start.x, other.start.y - wing!.start.y)).toBeGreaterThan(1.4)
      expect(wingOn(toggleWing(next, end), end)).toBeUndefined()
    }
  })
})

test('the tush push gets the yard, and says it isn’t legal everywhere', () => {
  const push = startersFor(11, 'pro').find(({ name }) => name === 'Tush Push')!
  expect(push.description).toMatch(/high school/i)
  expect(push.players.filter(({ pushes }) => pushes).length).toBeGreaterThanOrEqual(2)
  for (const look of looksFor('defense', eleven)) {
    const { outcome } = matchUp(push, look)
    expect([look.name, offenseWins(outcome!)]).toEqual([look.name, true])
  }
})
