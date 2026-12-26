import { create } from 'zustand'
import { draftSchema, type Draft } from '../types/draft'

// Saved in this browser only, until there are accounts.
const KEY = 'ttg-my-plays'

function read(): Draft[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
    if (raw === null) return []
    const saved: unknown = JSON.parse(raw)
    const items: unknown[] = Array.isArray(saved) ? saved : [saved]
    const drafts = items.flatMap((item) => {
      const result = draftSchema.safeParse(item)
      return result.success ? [result.data] : []
    })
    if (drafts.length < items.length) backUp(raw)
    return drafts
  } catch {
    if (raw !== null) backUp(raw)
    return []
  }
}

// Keeps plays we can't read, so the next save doesn't wipe them out.
function backUp(raw: string) {
  try {
    localStorage.setItem(`${KEY}-backup`, raw)
  } catch {
    // Storage is full or blocked. Nothing more to do.
  }
}

function write(drafts: Draft[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(drafts))
    return true
  } catch {
    return false
  }
}

type CustomPlays = {
  drafts: Draft[]
  // Both return false if the browser refused to save.
  save: (draft: Draft) => boolean
  remove: (id: string) => boolean
}

export const useCustomPlays = create<CustomPlays>()((set) => {
  // Reads storage again first, in case another tab saved a play.
  function change(update: (drafts: Draft[]) => Draft[]): boolean {
    const drafts = update(read())
    const saved = write(drafts)
    if (saved) set({ drafts })
    return saved
  }

  return {
    drafts: read(),
    save: (draft) =>
      change((drafts) =>
        drafts.some(({ id }) => id === draft.id)
          ? drafts.map((other) => (other.id === draft.id ? draft : other))
          : [...drafts, draft],
      ),
    remove: (id) => change((drafts) => drafts.filter((draft) => draft.id !== id)),
  }
})
