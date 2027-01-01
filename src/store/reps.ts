import { create } from 'zustand'
import { repSchema, type RepResult } from '../types/rep'
import { savedList } from '../storage/savedList'

const saved = savedList('reps', repSchema)

// Plenty to see progress, without filling the browser's storage. Everyone has their own limit,
// so one busy player doesn't push out the others.
const MOST = 1000
const MOST_EACH = 200
const MOST_IN_ALL = 5000

export function trimReps(reps: RepResult[]): RepResult[] {
  const left = new Map<string | undefined, number>()
  return reps
    .toReversed()
    .filter(({ playerId }) => {
      const room = left.get(playerId) ?? (playerId ? MOST_EACH : MOST)
      left.set(playerId, room - 1)
      return room > 0
    })
    .slice(0, MOST_IN_ALL)
    .toReversed()
}

type Reps = {
  // Oldest first.
  reps: RepResult[]
  // Returns false if the browser refused to save.
  add: (rep: RepResult) => boolean
  // Takes away everything one player did. Returns false if the browser refused.
  forget: (playerId: string) => boolean
}

export const useReps = create<Reps>()((set) => ({
  reps: saved.read(),
  add: (rep) => {
    const reps = saved.change((before) => trimReps([...before, rep]))
    if (reps) set({ reps })
    return reps !== undefined
  },
  forget: (playerId) => {
    const reps = saved.change((before) => before.filter((rep) => rep.playerId !== playerId))
    if (reps) set({ reps })
    return reps !== undefined
  },
}))

saved.watch((reps) => useReps.setState({ reps }))
