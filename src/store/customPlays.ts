import { create } from 'zustand'
import { savedList } from '../storage/savedList'
import { draftSchema, type Draft } from '../types/draft'

const saved = savedList('plays', draftSchema)

type CustomPlays = {
  drafts: Draft[]
  // Both return false if the browser refused to save.
  save: (draft: Draft) => boolean
  remove: (id: string) => boolean
}

export const useCustomPlays = create<CustomPlays>()((set) => {
  function change(update: (drafts: Draft[]) => Draft[]): boolean {
    const drafts = saved.change(update)
    if (drafts) set({ drafts })
    return drafts !== undefined
  }

  return {
    drafts: saved.read(),
    save: (draft) => {
      const now = { ...draft, savedAt: new Date().toISOString() }
      return change((drafts) =>
        drafts.some(({ id }) => id === now.id)
          ? drafts.map((other) => (other.id === now.id ? now : other))
          : [...drafts, now],
      )
    },
    remove: (id) => change((drafts) => drafts.filter((draft) => draft.id !== id)),
  }
})

saved.watch((drafts) => useCustomPlays.setState({ drafts }))
