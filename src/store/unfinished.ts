import { draftSchema, type Draft } from '../types/draft'
import { savedList } from './savedList'

// Plays being worked on that haven't been saved, in case the page closes. Newest first.
const list = savedList('ttg-unfinished', draftSchema)
const KEEP = 5

export function keepUnfinished(draft: Draft) {
  list.write([draft, ...list.read().filter(({ id }) => id !== draft.id)].slice(0, KEEP))
}

export function dropUnfinished(id: string) {
  const all = list.read()
  if (all.some((draft) => draft.id === id)) list.write(all.filter((draft) => draft.id !== id))
}

// Changes to this saved play, or with no id, the last new play that never got saved.
export const findUnfinished = (id: string | undefined, saved: Draft[]): Draft | undefined =>
  list.read().find((draft) => (id ? draft.id === id : draft.players.length > 0 && !saved.some((other) => other.id === draft.id)))
