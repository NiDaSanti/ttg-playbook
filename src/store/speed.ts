import { create } from 'zustand'
import { log } from '../log'

// How fast plays run, next to real life. The same everywhere, so it stays as you turn pages.
export const SPEEDS = [
  { speed: 0.25, name: '¼×' },
  { speed: 0.5, name: '½×' },
  { speed: 0.75, name: '¾×' },
  { speed: 1, name: '1×' },
  { speed: 1.5, name: '1½×' },
  { speed: 2, name: '2×' },
]

type SpeedStore = { speed: number; setSpeed: (speed: number) => void }

export const useSpeed = create<SpeedStore>()((set) => ({
  speed: 1,
  setSpeed: (speed) => {
    log('speedChanged', { speed })
    set({ speed })
  },
}))
