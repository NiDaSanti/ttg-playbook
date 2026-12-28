import { create } from 'zustand'
import { repSchema, type RepResult } from '../types/rep'
import { savedList } from './savedList'

const saved = savedList('ttg-reps', repSchema)
// Plenty to see progress, without filling the browser's storage.
const MOST = 1000

type Reps = {
  // Oldest first.
  reps: RepResult[]
  // Returns false if the browser refused to save.
  add: (rep: RepResult) => boolean
}

export const useReps = create<Reps>()((set) => ({
  reps: saved.read(),
  add: (rep) => {
    // Reads storage again first, in case another tab was practicing too.
    const reps = [...saved.read(), rep].slice(-MOST)
    const isSaved = saved.write(reps)
    if (isSaved) set({ reps })
    return isSaved
  },
}))
