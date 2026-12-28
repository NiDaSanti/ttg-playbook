import type { Draft, DraftPlayer } from '../types/draft'
import type { Group, Position } from '../types/play'
import { countSide, createPlayer, isSamePosition, sideOf } from './draft'

export type EditorState = {
  draft: Draft
  selectedId: string | null
  // Earlier versions of the players, for undo.
  past: DraftPlayer[][]
}

export type EditorAction =
  | { type: 'place'; group: Group; at: Position }
  | { type: 'select'; id: string | null }
  | { type: 'addPoint'; at: Position }
  // `sameStep` folds a whole drag into one undo step.
  | { type: 'update'; player: DraftPlayer; sameStep?: boolean }
  // Everyone at once, for a formation.
  | { type: 'setPlayers'; players: DraftPlayer[] }
  | { type: 'removePlayer' }
  // Only one player can be hot, so this turns the others off.
  | { type: 'toggleHot' }
  | { type: 'rename'; name: string }
  | { type: 'describe'; description: string }
  | { type: 'setCategory'; category: Draft['category'] }
  | { type: 'undo' }

export function startEditing(draft: Draft): EditorState {
  return { draft, selectedId: null, past: [] }
}

function withPlayers(state: EditorState, players: DraftPlayer[], sameStep = false): EditorState {
  return {
    ...state,
    draft: { ...state.draft, players },
    past: sameStep ? state.past : [...state.past, state.draft.players],
  }
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const { draft, selectedId, past } = state
  const { players } = draft

  switch (action.type) {
    case 'place':
      if (countSide(players, sideOf(action.group)) >= draft.teamSize) return state
      return withPlayers(state, [
        ...players,
        createPlayer(players, action.group, action.at, draft.teamSize),
      ])
    case 'select':
      return { ...state, selectedId: action.id }
    case 'addPoint': {
      const player = players.find(({ id }) => id === selectedId)
      if (!player || isSamePosition(player.points.at(-1) ?? player.start, action.at)) return state
      const next = { ...player, points: [...player.points, action.at] }
      return withPlayers(state, players.map((p) => (p.id === next.id ? next : p)))
    }
    case 'update':
      return withPlayers(
        state,
        players.map((p) => (p.id === action.player.id ? action.player : p)),
        action.sameStep,
      )
    case 'setPlayers':
      return withPlayers(state, action.players)
    case 'removePlayer':
      if (selectedId === null) return state
      return {
        ...withPlayers(state, players.filter(({ id }) => id !== selectedId)),
        selectedId: null,
      }
    case 'toggleHot':
      return withPlayers(
        state,
        players.map((p) => ({ ...p, hot: p.id === selectedId && !p.hot })),
      )
    case 'describe':
      return { ...state, draft: { ...draft, description: action.description } }
    case 'rename':
      return { ...state, draft: { ...draft, name: action.name } }
    case 'setCategory':
      return { ...state, draft: { ...draft, category: action.category } }
    case 'undo': {
      const previous = past.at(-1)
      if (!previous) return state
      return {
        draft: { ...draft, players: previous },
        selectedId: previous.some(({ id }) => id === selectedId) ? selectedId : null,
        past: past.slice(0, -1),
      }
    }
  }
}
