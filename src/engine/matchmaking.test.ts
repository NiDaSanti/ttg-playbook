import { describe, expect, test } from 'vitest'
import { formationsFor, lineUpIn } from '../data/formations'
import { looksFor } from '../data/starters'
import { draftSchema, type Draft, type DraftPlayer } from '../types/draft'
import { playSchema } from '../types/play'
import { draftToPlay, flipPlayers, giveJob, newDraft, playToDraft } from './draft'
import { editorReducer, startEditing } from './editor'
import { explain } from './explain'
import { runGauntlet } from './gauntlet'
import { jobOf } from './jobs'
import { FORMATS } from './league'
import {
  bringIn, clearMatches, edgeOf, isOutOfPlace, isRusher, leftOver, lineUpAcross, link, matchEveryone, pairsOf, shuffleCoverage, verdictOf,
} from './matchmaking'
import { matchUp } from './matchup'

const field = { teamSize: 11, fieldWidth: 53.3 }
const eleven = { ...field, format: undefined }
const offense = formationsFor('offense', eleven).find(({ name }) => name === 'Shotgun')!
const man = formationsFor('defense', eleven).find(({ players }) => players.filter(({ job }) => job === 'man').length >= 4)!
const both = lineUpIn(lineUpIn([], offense), man)
const label = (players: DraftPlayer[], name: string) => players.find((player) => player.label === name)!
const corner = both.find(({ label: name, job }) => name === 'C' && job === 'man')!
const takenBy = (players: DraftPlayer[], id: string) => players.find((player) => player.id === id)!.takes
const asDraft = (players: DraftPlayer[], category: Draft['category'] = 'defense'): Draft => ({ ...newDraft('custom-1', undefined, category), players })

describe('linking two players', () => {
  test('a defender picked first covers the receiver', () => {
    const { players, text } = link(both, corner.id, label(both, 'Z').id, field)!
    expect(text).toBe('C covers Z.')
    expect(takenBy(players, corner.id)).toMatchObject({ id: label(both, 'Z').id, label: 'Z', group: 'WR' })
  })

  test('a zone defender told to cover someone plays man', () => {
    const zoned = both.map((player) => (player.id === corner.id ? giveJob(player, 'zone') : player))
    const { players } = link(zoned, corner.id, label(both, 'X').id, field)!
    expect(players.find(({ id }) => id === corner.id)!.job).toBe('man')
  })

  test('a lineman blocks, whoever is picked first', () => {
    const rusher = both.find(isRusher)!
    const center = label(both.filter(({ group }) => group === 'OL'), 'C')
    for (const [a, b] of [[center, rusher], [rusher, center]]) {
      expect(takenBy(link(both, a.id, b.id, field)!.players, center.id)?.id).toBe(rusher.id)
    }
  })

  test('the same two again undoes it', () => {
    const once = link(both, corner.id, label(both, 'Z').id, field)!.players
    const twice = link(once, corner.id, label(both, 'Z').id, field)!
    expect(twice.text).toBe('C is free again.')
    expect(pairsOf(twice.players)).toEqual([])
  })

  test('two can take the same one', () => {
    const other = both.find(({ id, job }) => job === 'man' && id !== corner.id)!
    const x = label(both, 'X').id
    const once = link(both, corner.id, x, field)!.players
    const [pair] = pairsOf(link(once, other.id, x, field)!.players)
    expect(pair.by).toHaveLength(2)
    expect(edgeOf(pair)).toEqual({ side: 'defense', text: 'Double covered' })
  })

  test('teammates and the quarterback can’t be matched', () => {
    expect(link(both, label(both, 'X').id, label(both, 'Z').id, field)).toBeUndefined()
    expect(link(both, corner.id, label(both, 'Q').id, field)).toBeUndefined()
  })
})

describe('matching everyone', () => {
  test.each(FORMATS)('$name leaves no receiver or rusher alone', ({ id, league }) => {
    const kind = { teamSize: league.playersPerSide, fieldWidth: league.fieldWidth, format: league.playersPerSide === 11 ? undefined : id }
    for (const defense of formationsFor('defense', kind)) {
      const [first] = formationsFor('offense', kind)
      const players = matchEveryone(lineUpIn(lineUpIn([], first, kind.fieldWidth), defense, kind.fieldWidth), kind)
      const covering = pairsOf(players).filter(({ kind: type }) => type === 'cover')
      expect(covering.every(({ by }) => by.length === 1)).toBe(true)
      expect(covering.length).toBeGreaterThan(0)
      const play = draftToPlay({ ...asDraft(players), ...kind })
      expect(playSchema.safeParse(play).error).toBeUndefined()
    }
  })

  test('keeps what the coach picked', () => {
    const picked = link(both, corner.id, label(both, 'Z').id, field)!.players
    const all = matchEveryone(picked, field)
    expect(takenBy(all, corner.id)?.label).toBe('Z')
    expect(leftOver(all, 11)).toEqual({ receivers: [], rushers: [] })
    expect(pairsOf(clearMatches(all))).toEqual([])
  })

  test('shuffling gives everyone someone new, still in front of them', () => {
    const before = matchEveryone(both, field)
    const after = shuffleCoverage(before, field, () => 0.5)
    const had = new Map(pairsOf(before).map(({ target, by }) => [by[0].id, target.id]))
    const covering = pairsOf(after).filter(({ kind }) => kind === 'cover')
    expect(covering.map(({ target }) => target.label).sort()).toEqual(pairsOf(before).filter(({ kind }) => kind === 'cover').map(({ target }) => target.label).sort())
    for (const { target, by } of covering) expect(had.get(by[0].id)).not.toBe(target.id)
    // Room between defenders comes first, so a crowded one can end up a little to the side.
    expect(new Set(after.map(({ start }) => `${start.x} ${start.y}`)).size).toBe(after.length)
  })

  test('lining up across moves a defender over', () => {
    const { players } = link(both, corner.id, label(both, corner.start.x < 26 ? 'Z' : 'X').id, field)!
    expect(isOutOfPlace(players)).toBe(true)
    expect(isOutOfPlace(lineUpAcross(players, field))).toBe(false)
  })
})

describe('keeping matchups', () => {
  const matched = link(both, corner.id, label(both, 'Z').id, field)!.players

  test('another formation is searched for the same receiver', () => {
    for (const formation of formationsFor('offense', eleven)) {
      const players = lineUpIn(matched, formation)
      const takes = takenBy(players, corner.id)!
      const target = players.find(({ id }) => id === takes.id)
      if (formation.players.some(({ label: name }) => name === 'Z')) expect(target?.label).toBe('Z')
      if (target) expect(target.side).toBe('offense')
    }
  })

  test('deleting a player frees whoever had them', () => {
    const state = { ...startEditing(asDraft(matched)), selectedId: label(matched, 'Z').id }
    expect(takenBy(editorReducer(state, { type: 'removePlayer' }).draft.players, corner.id)).toBeUndefined()
  })

  test('saving, copying and flipping keep it', () => {
    const draft = asDraft(matched)
    expect(draftSchema.parse(JSON.parse(JSON.stringify(draft)))).toEqual(JSON.parse(JSON.stringify(draft)))
    const copy = playToDraft(draftToPlay(draft), 'copy')
    const taking = copy.players.find(({ takes }) => takes)!
    expect(taking.takes).toMatchObject({ id: undefined, label: 'Z' })
    expect(playSchema.safeParse(draftToPlay(copy)).error).toBeUndefined()
    const flipped = flipPlayers(matched)
    expect(takenBy(flipped, corner.id)!.across).toBeCloseTo(1 - takenBy(matched, corner.id)!.across)
    expect(pairsOf(flipped)).toHaveLength(1)
  })

  test('it only counts while that is the job', () => {
    const zoned = matched.map((player) => (player.id === corner.id ? giveJob(player, 'zone') : player))
    expect(pairsOf(zoned)).toEqual([])
    expect(draftToPlay(asDraft(zoned)).players.every(({ takes }) => !takes)).toBe(true)
    const back = zoned.map((player) => (player.id === corner.id ? giveJob(player, 'man') : player))
    expect(pairsOf(back)).toHaveLength(1)
  })

  test('the assignment and the explanation say who', () => {
    const play = draftToPlay(asDraft(matched))
    expect(jobOf(play.players.find(({ id }) => id === corner.id)!, play)).toMatch(/^Man coverage on Z\./)
    expect(explain(play).find(({ title }) => title === 'Matchups')?.text).toBe('C covers Z.')
  })
})

describe('running it', () => {
  const [slants] = looksFor('offense', eleven)
  const lined = bringIn(lineUpIn([], man), slants)

  test('against the players drawn, a defender goes with the receiver that was picked', () => {
    const receivers = lined.filter(({ group }) => group === 'WR')
    for (const target of receivers) {
      const defender = lined.find(({ job, label: name }) => job === 'man' && name === 'C')!
      const players = lineUpAcross(link(lined, defender.id, target.id, field)!.players, field)
      const play = draftToPlay(asDraft(players))
      const { play: ran, outcome } = matchUp(play, { ...play, category: 'offense' })
      const [a, b] = [ran.players.find(({ id }) => id === defender.id)!, ran.players.find(({ id }) => id === `vs-${target.id}`)!]
      expect(a.start).toEqual(play.players.find(({ id }) => id === defender.id)!.start)
      expect(a.takes?.label).toBe(target.label)
      expect(Math.hypot(a.path.at(-1)!.x - b.path.at(-1)!.x, a.path.at(-1)!.y - b.path.at(-1)!.y)).toBeLessThan(7)
      expect(outcome).toBeDefined()
      expect(verdictOf(outcome!).title).toBeTruthy()
    }
  })

  test('against another offense, the same letter is found', () => {
    const defender = lined.find(({ job, label: name }) => job === 'man' && name === 'C')!
    const play = draftToPlay(asDraft(link(lined, defender.id, label(lined, 'Z').id, field)!.players))
    for (const { matchup, opponent } of runGauntlet(play, looksFor('offense', eleven))) {
      const mine = matchup.play.players.find(({ id }) => id === defender.id)!
      if (opponent.players.some(({ label: name, group }) => name === 'Z' && group === 'WR')) expect(mine.takes?.label).toBe('Z')
      expect(new Set(matchup.play.players.map(({ id }) => id)).size).toBe(matchup.play.players.length)
    }
  })

  test('a lineman goes to the rusher that was picked', () => {
    const rush = lined.filter(isRusher).sort((a, b) => a.start.x - b.start.x)
    const guard = lined.filter(({ group }) => group === 'OL').sort((a, b) => a.start.x - b.start.x)[1]
    const play = draftToPlay(asDraft(link(lined, guard.id, rush[0].id, field)!.players, 'offense'))
    const { play: ran } = matchUp(play, { ...play, category: 'defense' })
    const mine = ran.players.find(({ id }) => id === guard.id)!
    expect(mine.takes?.id).toBe(rush[0].id)
    expect(mine.job).toMatch(/^Your block:/)
  })
})
