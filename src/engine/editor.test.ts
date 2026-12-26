import { expect, test } from 'vitest'
import { movePlayer, newDraft } from './draft'
import { editorReducer, startEditing, type EditorAction } from './editor'

const run = (...actions: EditorAction[]) =>
  actions.reduce(editorReducer, startEditing(newDraft('custom-1')))

const place: EditorAction = { type: 'place', group: 'WR', at: { x: 8, y: -1 } }
const select: EditorAction = { type: 'select', id: 'p1' }
const undo: EditorAction = { type: 'undo' }

test('draws a path for the selected player only', () => {
  const at = { x: 8, y: 5 }
  expect(run(place, { type: 'addPoint', at }).draft.players[0].points).toEqual([])
  expect(run(place, select, { type: 'addPoint', at }).draft.players[0].points).toEqual([at])
})

test('stops at 11 players a side', () => {
  const eleven = Array.from({ length: 12 }, () => place)
  expect(run(...eleven).draft.players).toHaveLength(11)
  expect(run(...eleven, { ...place, group: 'LB' }).draft.players).toHaveLength(12)
})

test('a drag undoes in one step', () => {
  const [player] = run(place).draft.players
  const dragged = run(
    place,
    { type: 'update', player: movePlayer(player, { x: 9, y: -1 }) },
    { type: 'update', player: movePlayer(player, { x: 12, y: -1 }), sameStep: true },
  )
  expect(dragged.draft.players[0].start.x).toBe(12)
  expect(editorReducer(dragged, undo).draft.players[0].start.x).toBe(8)
})

test('undo brings back a deleted player and keeps the name', () => {
  const state = run(place, select, { type: 'removePlayer' }, { type: 'rename', name: 'Go' }, undo)
  expect(state.draft.players).toHaveLength(1)
  expect(state.draft.name).toBe('Go')
})

test('undoing a placement clears the selection', () => {
  expect(run(place, select, undo).selectedId).toBeNull()
})

test('only one player is hot at a time, and tapping again turns it off', () => {
  const hot: EditorAction = { type: 'toggleHot' }
  const other: EditorAction = { type: 'select', id: 'p2' }
  const marks = (...actions: EditorAction[]) =>
    run(place, place, select, hot, ...actions).draft.players.map((player) => player.hot)
  expect(marks()).toEqual([true, false])
  expect(marks(other, hot)).toEqual([false, true])
  expect(marks(hot)).toEqual([false, false])
})
