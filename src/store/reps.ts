import { create } from 'zustand'
import { repSchema, type RepResult } from '../types/rep'
import { savedList } from '../storage/savedList'

const saved = savedList('reps', repSchema)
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
    const reps = saved.change((before) => [...before, rep].slice(-MOST))
    if (reps) set({ reps })
    return reps !== undefined
  },
}))

saved.watch((reps) => useReps.setState({ reps }))
