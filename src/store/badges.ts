import { create } from 'zustand'
import { badgeSchema, type Badge } from '../types/badge'
import { savedList } from '../storage/savedList'

const saved = savedList('badges', badgeSchema)

type Badges = {
  badges: Badge[]
  // Gives back only the ones that are new.
  earn: (ids: string[], playName: string) => string[]
}

export const useBadges = create<Badges>()((set) => ({
  badges: saved.read(),
  earn: (ids, playName) => {
    // Reads storage again first, in case another tab won something.
    const before = saved.read()
    const fresh = ids.filter((id) => !before.some((badge) => badge.id === id))
    if (fresh.length === 0) return []
    const badges = [...before, ...fresh.map((id) => ({ id, playName, at: new Date().toISOString() }))]
    // Shown either way. If the browser won't keep it, it can be won again.
    saved.change(() => badges)
    set({ badges })
    return fresh
  },
}))

saved.watch((badges) => useBadges.setState({ badges }))
