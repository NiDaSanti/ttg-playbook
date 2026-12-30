import { describe, expect, test } from 'vitest'
import { FORMATIONS, formationsFor, lineUpIn } from '../data/formations'
import { plays } from '../data/plays'
import { isFlag, looksFor, startersFor } from '../data/starters'
import { playSchema } from '../types/play'
import { conceptsFor, runConcept } from './concepts'
import { draftToPlay, newDraft } from './draft'
import { playsForDrill } from './drill'
import { editorReducer, startEditing } from './editor'
import { gradeOf, runGauntlet } from './gauntlet'
import { FORMATS, formatOf } from './league'
import { isRun, matchUp, runSpecial } from './matchup'

const kindOf = ({ league, id }: (typeof FORMATS)[number]) => ({ teamSize: league.playersPerSide, fieldWidth: league.fieldWidth, format: id })

describe.each(FORMATS)('$name', (format) => {
  const kind = kindOf(format)

  test('has formations for both sides, with room between players', () => {
    for (const side of ['offense', 'defense'] as const) {
      const formations = formationsFor(side, kind)
      expect(formations.length).toBeGreaterThanOrEqual(2)
      for (const formation of formations) {
        const players = lineUpIn([], formation, kind.fieldWidth)
        expect([formation.name, players.length]).toEqual([formation.name, kind.teamSize])
        for (const [i, a] of players.entries()) {
          expect(a.start.x).toBeGreaterThanOrEqual(1)
          expect(a.start.x).toBeLessThanOrEqual(kind.fieldWidth - 1)
          for (const b of players.slice(i + 1)) {
            const apart = Math.hypot(a.start.x - b.start.x, a.start.y - b.start.y)
            expect([formation.name, a.label, b.label, apart >= 1.4]).toEqual([formation.name, a.label, b.label, true])
          }
        }
      }
    }
  })

  test('runs every concept from every formation', () => {
    const [defense] = looksFor('defense', kind)
    for (const formation of formationsFor('offense', kind)) {
      const lined = lineUpIn([], formation, kind.fieldWidth)
      for (const concept of conceptsFor(lined)) {
        const name = `${formation.name} ${concept.name}`
        const players = runConcept(lined, concept, kind.fieldWidth, isFlag(format.id))
        const play = playSchema.parse(draftToPlay({ ...newDraft('a', format.league), name, players }))
        expect([name, isRun(play)]).toEqual([name, concept.run !== undefined])
        expect([name, matchUp(play, defense).outcome !== undefined]).toEqual([name, true])
      }
    }
  })

  test('can be tested from either side', () => {
    const [offense, defense] = [looksFor('offense', kind), looksFor('defense', kind)]
    expect(new Set([...offense, ...defense].map(({ id }) => id)).size).toBe(offense.length + defense.length)
    expect(runGauntlet(offense[0], defense)).toHaveLength(defense.length)
    expect(runGauntlet(defense[0], offense)).toHaveLength(offense.length)
  })
})

test('formats that share a size are told apart, and old settings still match one', () => {
  for (const { league, id } of FORMATS) expect(formatOf(league)?.id).toBe(id)
  expect(formatOf({ playersPerSide: 11, fieldWidth: 53.3 })?.id).toBe('school')
  expect(formatOf({ playersPerSide: 10, fieldWidth: 53.3, format: 'pro' })).toBeUndefined()
})

test('nobody rushes in 7-on-7 passing', () => {
  for (const play of looksFor('defense', kindOf(FORMATS.find(({ id }) => id === 'passing')!))) expect(play.rushers ?? []).toEqual([])
})

test.each([5, 6, 7, 8, 9])('%i-player teams start with plays, and can practice with them', (size) => {
  const starters = startersFor(size)
  expect(starters.length).toBeGreaterThan(6)
  for (const kind of ['open', 'run-pass'] as const) {
    const { offense, defense } = playsForDrill(kind, starters)
    expect(Math.min(offense.length, defense.length)).toBeGreaterThan(0)
  }
})

test('linebackers on a narrow field stay in front of the ball', () => {
  const kind = kindOf(FORMATS[0])
  const [offense] = looksFor('offense', kind)
  const { play } = matchUp(offense, looksFor('defense', kind)[0])
  for (const { start } of play.players) expect(start.x).toBeLessThanOrEqual(30)
})

test('changing the kind of football can be undone', () => {
  const lined = lineUpIn([], FORMATIONS[0])
  const start = startEditing({ ...newDraft('a'), players: lined })
  const flag = editorReducer(start, { type: 'setFormat', players: [], teamSize: 5, fieldWidth: 30, format: 'flag-5' })
  expect(flag.draft).toMatchObject({ teamSize: 5, fieldWidth: 30, players: [] })
  expect(editorReducer(flag, { type: 'undo' }).draft).toMatchObject({ teamSize: 11, fieldWidth: 53.3, players: lined })
})

test('grades go from the drawing board to unstoppable', () => {
  expect([0, 2, 4, 6, 8].map((wins) => gradeOf(wins, 8).stars)).toEqual([1, 2, 3, 4, 5])
})

const builtIn = FORMATS.map(({ id, league }) => ({ id, league, plays: startersFor(league.playersPerSide, id) }))

test('there are 488 built-in plays, and no two are the same', () => {
  const all = new Map([...plays, ...builtIn.flatMap((kind) => kind.plays)].map((play) => [play.id, play]))
  expect(all.size).toBe(488)
  // Two names for one play would be cheating, so this looks at what everyone does.
  const seen = new Map<string, string>()
  for (const { id, category, teamSize, fieldWidth, ballCarrier, rushers = [], kick, players: everyone } of all.values()) {
    const players = category === 'special-teams' ? everyone : everyone.filter(({ side }) => side === category)
    const jobs = players
      .map((player) => JSON.stringify([player.start, player.motion, player.path, player.covers, player.id === ballCarrier, rushers.includes(player.id)]))
      .sort()
    const key = JSON.stringify([teamSize, fieldWidth, kick?.type, kick?.to, jobs])
    expect([id, seen.get(key)]).toEqual([id, undefined])
    seen.set(key, id)
  }
})

test('every kind of football has plenty of plays, and only the ones that kick have kicks', () => {
  const kicks = Object.fromEntries(builtIn.map(({ id, plays: ours }) => [id, ours.filter(({ kind }) => kind === 'kick').length]))
  expect(kicks).toEqual({ 'flag-5': 0, 'flag-7': 0, passing: 0, six: 14, eight: 14, nine: 14, arena: 8, school: 14, college: 14, pro: 14 })
  for (const { plays: ours } of builtIn) expect(ours.filter(({ kind }) => kind !== 'kick').length).toBeGreaterThanOrEqual(39)
})

test.each(builtIn)('the $id plays are ready to use', ({ id, league, plays: ours }) => {
  const kind = { teamSize: league.playersPerSide, format: id }
  expect(new Set(ours.map(({ name }) => name)).size).toBe(ours.length)
  for (const side of ['offense', 'defense'] as const) {
    for (const { name, playId } of formationsFor(side, kind)) {
      expect([name, playId !== undefined || ours.some((play) => play.name.startsWith(name))]).toEqual([name, true])
    }
  }
  const [offense, defense] = [ours.filter(({ category }) => category === 'offense'), ours.filter(({ category }) => category === 'defense')]
  for (const play of ours) {
    playSchema.parse(play)
    if (play.category === 'special-teams') {
      expect([play.name, play.players.length]).toEqual([play.name, league.playersPerSide * 2])
      expect([play.name, runSpecial(play)?.outcome !== undefined]).toEqual([play.name, true])
      continue
    }
    expect([play.name, play.players.length, play.goodOn!.length > 0]).toEqual([play.name, league.playersPerSide, true])
    expect(play.description).not.toContain('undefined')
    const opponent = play.category === 'offense' ? defense[0] : offense[0]
    expect([play.name, matchUp(play, opponent).outcome !== undefined]).toEqual([play.name, true])
  }
})

test('a left formation has its extra receivers on the left', () => {
  const trips = startersFor(8, 'arena').find(({ name }) => name === 'Trips Left QB Keeper')!
  expect(trips.players.filter(({ group, start }) => group === 'WR' && start.x < 14)).toHaveLength(3)
})
