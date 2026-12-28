import { describe, expect, test } from 'vitest'
import { FORMATIONS, lineUpIn } from '../data/formations'
import { plays } from '../data/plays'
import type { Draft, DraftPlayer } from '../types/draft'
import { playSchema } from '../types/play'
import { asOption, draftToPlay, flipPlayers, fromOption, newDraft, setMotion } from './draft'
import { editorReducer, startEditing } from './editor'
import { jobOf } from './jobs'
import { isRun, matchUp } from './matchup'
import { motionPath, playStart, positionAt } from './motion'
import { withOptions } from './options'
import { isAssigned, treesFor } from './routes'

const lined = lineUpIn([], FORMATIONS[0])
const find = (label: string, players = lined) => players.find((player) => player.label === label)!
const draftWith = (...changed: DraftPlayer[]): Draft => ({
  ...newDraft('custom-1'),
  name: 'Test',
  players: lined.map((player) => changed.find(({ id }) => id === player.id) ?? player),
})
const defense = (id: string) => plays.find((play) => play.id === id)!
const route = (player: DraftPlayer, name: string) => treesFor(player).flatMap(({ presets }) => presets).find((preset) => preset.name === name)!

describe('motion', () => {
  const x = { ...find('X'), points: [{ x: 8, y: 5 }, { x: 14, y: 9 }] }
  const moved = setMotion(x, 'across', lined)

  test('across ends on the other side, with room, and the route still breaks inside', () => {
    expect(moved.motion).toMatchObject({ x: x.start.x, y: x.start.y })
    expect(moved.start.x).toBeGreaterThan(30)
    for (const other of lined.filter(({ id }) => id !== x.id)) {
      expect(Math.hypot(other.start.x - moved.start.x, other.start.y - moved.start.y)).toBeGreaterThan(2)
    }
    expect(moved.points[1].x).toBeLessThan(moved.points[0].x)
  })

  test('turning it off puts everything back', () => {
    const back = setMotion(moved, null, lined)
    expect([back.start, back.points, back.motion]).toEqual([x.start, x.points, undefined])
  })

  test('it plays before the snap, behind the line, and ends at the snap', () => {
    const play = playSchema.parse(draftToPlay(draftWith(moved)))
    const player = play.players.find(({ id }) => id === x.id)!
    expect(playStart(play)).toBeLessThan(-player.motion!.seconds)
    expect(positionAt(player, playStart(play))).toEqual({ x: x.start.x, y: x.start.y })
    expect(positionAt(player, 0)).toEqual(player.start)
    const middle = positionAt(player, -player.motion!.seconds / 2)
    expect(middle.y).toBeLessThan(-2)
    expect(jobOf(player, play)).toMatch(/^Go in motion to the right\. /)
  })

  test('a play without motion starts at the snap', () => {
    expect(playStart(draftToPlay(draftWith()))).toBe(0)
  })

  test('someone follows him in man, and nobody does in zone', () => {
    const play = draftToPlay(draftWith(moved))
    const movers = (id: string) => matchUp(play, defense(id)).play.players.filter(({ side, motion }) => side === 'defense' && motion)
    expect(movers('2-man')).toHaveLength(1)
    expect(movers('cover-3')).toHaveLength(0)
  })

  test('a defender moves in a straight line', () => {
    expect(motionPath({ x: 5, y: 6 }, { x: 45, y: 6 })).toHaveLength(2)
  })
})

describe('options', () => {
  const x = find('X')
  const [go, slant] = [route(x, 'Go'), route(x, 'Slant')]
  const withOption = (when: 'man' | 'zone' | 'blitz' | 'other', read = ''): DraftPlayer => ({
    ...x,
    points: go.points,
    option: { when, read, points: slant.points, pathType: 'route' },
  })
  const took = (player: DraftPlayer, id: string) =>
    matchUp(draftToPlay(draftWith(player)), defense(id)).optioned!.map(({ label }) => label)

  test('are taken only when the read is there', () => {
    expect(took(withOption('man'), '2-man')).toEqual(['X'])
    expect(took(withOption('man'), 'cover-3')).toEqual([])
    expect(took(withOption('zone'), 'cover-3')).toEqual(['X'])
    expect(took(withOption('blitz'), 'cover-3')).toEqual([])
    expect(took(withOption('blitz'), 'fire-zone')).toEqual(['X'])
    expect(took(withOption('other', 'the end crashes'), '2-man')).toEqual([])
  })

  test('the path that runs is the one that was read', () => {
    const play = draftToPlay(draftWith(withOption('man')))
    const end = (id: string) => matchUp(play, defense(id)).play.players.find((player) => player.id === x.id)!.path.at(-1)!
    expect(end('2-man').x).toBeGreaterThan(end('cover-3').x + 3)
    expect(withOptions(play).players.find(({ id }) => id === x.id)!.path.at(-1)).toMatchObject(slant.points.at(-1)!)
  })

  test('are put in words', () => {
    const say = (player: DraftPlayer) => {
      const play = playSchema.parse(draftToPlay(draftWith(player)))
      return jobOf(play.players.find(({ id }) => id === x.id)!, play)
    }
    expect(say(withOption('man'))).toMatch(/^Go route\. Run up to 20 yards\. If it’s man: slant route\. Run up to 3 yards, then break inside/)
    expect(say(withOption('other', 'the end crashes'))).toContain('If the end crashes: ')
    expect(say({ ...x, note: 'Sell the go.' })).toBe('Sell the go.')
  })

  test('drawing one leaves the first assignment alone', () => {
    const player = withOption('man')
    const drawn = fromOption(player, { ...asOption(player), points: [{ x: 9, y: 9 }] })
    expect(drawn.points).toEqual(go.points)
    expect(drawn.option!.points).toEqual([{ x: 9, y: 9 }])
  })
})

test('every one-tap assignment makes a valid play, and shows as chosen', () => {
  for (const player of lined) {
    for (const { presets } of treesFor(player)) {
      for (const preset of presets) {
        const given = { ...player, points: preset.points, pathType: preset.pathType }
        expect([player.label, preset.name, isAssigned(given, preset)]).toEqual([player.label, preset.name, true])
        expect(playSchema.safeParse(draftToPlay(draftWith(given))).success).toBe(true)
      }
    }
  }
})

test('routes break the right way from both sides', () => {
  const [x, z] = [find('X'), find('Z')]
  expect(route(x, 'In').points[1].x).toBeGreaterThan(x.start.x)
  expect(route(z, 'In').points[1].x).toBeLessThan(z.start.x)
})

test('whoever carries the ball makes it a run', () => {
  const r = find('R')
  const play = draftToPlay(draftWith({ ...r, points: route(r, 'Dive right').points, carries: true }))
  expect([play.ballCarrier, isRun(play)]).toEqual([r.id, true])
})

test('flipping twice changes nothing', () => {
  const players = draftWith(setMotion(find('X'), 'across', lined)).players
  const back = flipPlayers(flipPlayers(players))
  back.forEach((player, i) => expect(player.start.x).toBeCloseTo(players[i].start.x))
})

test('redo brings back what undo took away, until something new is done', () => {
  const start = startEditing(draftWith())
  const changed = editorReducer(start, { type: 'setPlayers', players: [] })
  const undone = editorReducer(changed, { type: 'undo' })
  expect(undone.draft.players).toHaveLength(11)
  expect(editorReducer(undone, { type: 'redo' }).draft.players).toHaveLength(0)
  expect(editorReducer(editorReducer(undone, { type: 'setPlayers', players: lined }), { type: 'redo' }).draft.players).toHaveLength(11)
})
