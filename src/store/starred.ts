import { z } from 'zod'
import { create } from 'zustand'
import { savedList } from '../storage/savedList'

// The plays a coach wants close by, by id.
const saved = savedList('starred', z.string().min(1))

type Starred = {
  starred: string[]
  // Adds a star, or takes it off. Returns false if the browser refused to save.
  toggle: (id: string) => boolean
}

export const useStarred = create<Starred>()((set) => ({
  starred: saved.read(),
  toggle: (id) => {
    const starred = saved.change((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]))
    if (starred) set({ starred })
    return starred !== undefined
  },
}))

saved.watch((starred) => useStarred.setState({ starred }))
