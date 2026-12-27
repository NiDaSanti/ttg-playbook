import { create } from 'zustand'
import { draftSchema, type Draft } from '../types/draft'
import { savedList } from './savedList'

const saved = savedList('ttg-my-plays', draftSchema)

type CustomPlays = {
  drafts: Draft[]
  // Both return false if the browser refused to save.
  save: (draft: Draft) => boolean
  remove: (id: string) => boolean
}

export const useCustomPlays = create<CustomPlays>()((set) => {
  // Reads storage again first, in case another tab saved a play.
  function change(update: (drafts: Draft[]) => Draft[]): boolean {
    const drafts = update(saved.read())
    const isSaved = saved.write(drafts)
    if (isSaved) set({ drafts })
    return isSaved
  }

  return {
    drafts: saved.read(),
    save: (draft) =>
      change((drafts) =>
        drafts.some(({ id }) => id === draft.id)
          ? drafts.map((other) => (other.id === draft.id ? draft : other))
          : [...drafts, draft],
      ),
    remove: (id) => change((drafts) => drafts.filter((draft) => draft.id !== id)),
  }
})
