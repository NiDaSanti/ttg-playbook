import type { Draft, DraftPlayer } from '../types/draft'
import type { FieldNote, Group, Kick, Position, Situation } from '../types/play'
import { countSide, createPlayer, flipPlayers, isSamePosition, sideOf } from './draft'
import { relink } from './matchmaking'
import { giveTo } from './moves'

// What undo brings back: the players, and the kind of football they're lined up for.
type Version = Pick<Draft, 'players' | 'teamSize' | 'fieldWidth' | 'format' | 'notes' | 'kick'>

export type EditorState = {
  draft: Draft
  selectedId: string | null
  // Earlier versions, for undo.
  past: Version[]
  // Undone versions, latest last, for redo.
  future: Version[]
}

export type EditorAction =
  | { type: 'place'; group: Group; at: Position }
  | { type: 'select'; id: string | null }
  | { type: 'addPoint'; at: Position }
  // `sameStep` folds a whole drag into one undo step.
  | { type: 'update'; player: DraftPlayer; sameStep?: boolean }
  // Everyone at once, for a formation.
  | { type: 'setPlayers'; players: DraftPlayer[] }
  // Another kind of football, and who lines up for it.
  | ({ type: 'setFormat' } & Version)
  | { type: 'removePlayer' }
  // Only one player can be hot, so this turns the others off.
  | { type: 'toggleHot' }
  | { type: 'rename'; name: string }
  | { type: 'describe'; description: string }
  | { type: 'setCategory'; category: Draft['category'] }
  // Only one player carries the ball too.
  | { type: 'toggleCarries' }
  // A whole kicking play, or a change to the kick.
  | { type: 'setKick'; kick: Kick | undefined; players?: DraftPlayer[]; sameStep?: boolean }
  | { type: 'setNotes'; notes: FieldNote[]; sameStep?: boolean }
  // The whole play the other way around, notes too.
  | { type: 'flip' }
  | { type: 'setGoodOn'; goodOn: Situation[] }
  | { type: 'undo' }
  | { type: 'redo' }

export function startEditing(draft: Draft): EditorState {
  return { draft, selectedId: null, past: [], future: [] }
}

const versionOf = ({ players, teamSize, fieldWidth, format, notes, kick }: Draft): Version => ({ players, teamSize, fieldWidth, format, notes, kick })

function withPlayers(state: EditorState, players: DraftPlayer[], sameStep = false): EditorState {
  return {
    ...state,
    draft: { ...state.draft, players },
    past: sameStep ? state.past : [...state.past, versionOf(state.draft)],
    future: [],
  }
}

// Another version, with the same one selected if he's in it.
function showing(state: EditorState, version: Version): EditorState {
  const isThere = version.players.some(({ id }) => id === state.selectedId)
  return { ...state, draft: { ...state.draft, ...version }, selectedId: isThere ? state.selectedId : null }
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const { draft, selectedId, past, future } = state
  const { players } = draft

  switch (action.type) {
    case 'place':
      if (countSide(players, sideOf(action.group)) >= draft.teamSize) return state
      return withPlayers(
        state,
        relink([...players, createPlayer(players, action.group, action.at, draft.teamSize)], draft.fieldWidth),
      )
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
    case 'setFormat': {
      const { players: next, teamSize, fieldWidth, format, kick } = action
      return { ...withPlayers(state, next), draft: { ...draft, players: next, teamSize, fieldWidth, format, kick, notes: draft.notes?.map((note) => ({ ...note, x: Math.min(note.x, fieldWidth - 1) })) }, selectedId: null }
    }
    case 'setKick':
      return { ...withPlayers(state, action.players ?? players, action.sameStep), draft: { ...draft, players: action.players ?? players, kick: action.kick }, selectedId: action.players ? null : selectedId }
    case 'removePlayer': {
      if (selectedId === null) return state
      const removed = withPlayers(
          state,
          players
            .filter(({ id }) => id !== selectedId)
            // Nobody is left to take, and the next player added could get the same id.
            .map((player) => (player.takes?.id === selectedId ? { ...player, takes: undefined } : player)),
      )
      const { kick } = draft
      const left = (id?: string) => (id === selectedId ? undefined : id)
      return { ...removed, draft: { ...removed.draft, kick: kick && { ...kick, by: left(kick.by), returner: left(kick.returner) } }, selectedId: null }
    }
    case 'toggleHot':
      return withPlayers(
        state,
        players.map((p) => ({ ...p, hot: p.id === selectedId && !p.hot })),
      )
    case 'toggleCarries':
      return withPlayers(
        state,
        giveTo(players, players.find(({ id }) => id === selectedId)?.carries ? undefined : (selectedId ?? undefined)),
      )
    case 'setNotes':
      return { ...withPlayers(state, players, action.sameStep), draft: { ...draft, notes: action.notes } }
    case 'flip': {
      const notes = draft.notes?.map((note) => ({ ...note, x: Math.round((draft.fieldWidth - note.x) * 100) / 100 }))
      const flipped = withPlayers(state, flipPlayers(players, draft.fieldWidth))
      const kick = draft.kick && { ...draft.kick, to: { ...draft.kick.to, x: Math.round((draft.fieldWidth - draft.kick.to.x) * 100) / 100 } }
      return { ...flipped, draft: { ...flipped.draft, notes, kick } }
    }
    case 'setGoodOn':
      return { ...state, draft: { ...draft, goodOn: action.goodOn } }
    case 'describe':
      return { ...state, draft: { ...draft, description: action.description } }
    case 'rename':
      return { ...state, draft: { ...draft, name: action.name } }
    case 'setCategory':
      return { ...state, draft: { ...draft, category: action.category, kick: action.category === 'special-teams' ? draft.kick : undefined } }
    case 'undo': {
      const previous = past.at(-1)
      if (!previous) return state
      return { ...showing(state, previous), past: past.slice(0, -1), future: [...future, versionOf(draft)] }
    }
    case 'redo': {
      const next = future.at(-1)
      if (!next) return state
      return { ...showing(state, next), past: [...past, versionOf(draft)], future: future.slice(0, -1) }
    }
  }
}
