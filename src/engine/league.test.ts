import { expect, test } from 'vitest'
import { bookOf, playsFor } from '../data/book'
import { plays } from '../data/plays'
import { startersFor } from '../data/starters'
import { leagueSchema } from '../types/league'
import { createPlayer, draftToPlay, movePlayer, newDraft } from './draft'
import { editorReducer, startEditing, type EditorAction } from './editor'
import { factsOf, summaryOf } from './facts'
import { jobOf } from './jobs'
import { FORMATS } from './league'
import { firstDownOf, nextDown, situationOf } from './results'

const flag = FORMATS.find(({ id }) => id === 'flag-5')!.league
const draft = newDraft('mine', flag)

test.each(FORMATS)('$name is a valid league', ({ league }) => {
  expect(leagueSchema.safeParse(league).success).toBe(true)
})

test('a new play keeps the team size and field it was drawn with', () => {
  expect(draftToPlay(draft)).toMatchObject({ teamSize: 5, fieldWidth: 30 })
})

test('five-player teams stop at five a side', () => {
  const place: EditorAction = { type: 'place', group: 'WR', at: { x: 8, y: -1 } }
  const state = Array.from({ length: 7 }, () => place).reduce(editorReducer, startEditing(draft))
  expect(state.draft.players).toHaveLength(5)
})

test('paths stay inside a narrow field', () => {
  const player = { ...createPlayer([], 'WR', { x: 10, y: -1 }), points: [{ x: 20, y: 5 }] }
  expect(movePlayer(player, { x: 25, y: -1 }, 30).points[0].x).toBe(29)
})

test('a small team has a center who can run a route', () => {
  const center = createPlayer([], 'OL', { x: 15, y: -1 }, 5)
  expect(center.label).toBe('C')
  const still = draftToPlay({ ...draft, players: [center] })
  expect(jobOf(still.players[0], still)).toBe('Snap the ball.')
  const running = draftToPlay({ ...draft, players: [{ ...center, points: [{ x: 15, y: 6 }] }] })
  expect(factsOf(running)).toContainEqual({ label: 'Routes', value: '1' })
  expect(factsOf(running)).toContainEqual({ label: 'Blocking', value: '0' })
  expect(summaryOf(running)).toBe('5 players')
})

test('inside and outside follow the width of the field', () => {
  const wide = createPlayer([], 'WR', { x: 26, y: -1 })
  const play = draftToPlay({ ...draft, players: [{ ...wide, points: [{ x: 20, y: 5 }] }] })
  expect(jobOf(play.players[0], play)).toBe('Angle inside to 5 yards.')
})

test('games with the same number of players have their own plays', () => {
  expect(playsFor(8, [], 'arena')).not.toEqual(playsFor(8, [], 'eight'))
  expect(playsFor(11, [], 'pro')).not.toEqual(playsFor(11, [], 'school'))
})

test('each team size sees only its own plays', () => {
  const five = draftToPlay(draft)
  const eleven = draftToPlay(newDraft('big'))
  expect(playsFor(5, [five, eleven])).toEqual([five, ...startersFor(5)])
  expect(playsFor(11, [five, eleven])).toEqual([eleven, ...plays, ...startersFor(11)])
  expect(bookOf([five, eleven], 5).pages.at(-1)!.play.id).toBe('mine')
})

test.each([
  [1, 20, 'first'],
  [3, 4, 'short'],
  [3, 12, 'medium'],
  [3, 15, 'long'],
  [2, 25, 'long'],
])('down %i and %i with 20 to a first down is %s', (down, distance, situation) => {
  expect(situationOf({ down, distance, redZone: false }, 20)).toBe(situation)
})

test('a first down starts over at the league distance', () => {
  const now = { down: 2, distance: 8, redZone: false }
  expect(nextDown(now, { yards: 9, ending: 'normal' }, 20)).toEqual(firstDownOf(20))
  expect(nextDown(now, { yards: 3, ending: 'normal' }, 20)).toEqual({ ...now, down: 3, distance: 5 })
})
