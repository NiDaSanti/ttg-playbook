import { create } from 'zustand'

// The position being studied. It stays picked as you turn pages, so a player can
// read their own job through the whole book.
type MyPosition = {
  // An id alone isn't enough: in coaches' own plays "p1" can be anyone.
  mine?: { id: string; label: string }
  pick: (player?: { id: string; label: string }) => void
}

export const useMyPosition = create<MyPosition>()((set) => ({
  pick: (player) => set({ mine: player && { id: player.id, label: player.label } }),
}))
