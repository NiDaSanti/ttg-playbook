import { create } from 'zustand'
import { playSound, setSound } from '../sound/player'

const KEY = 'ttg-sound'

// On until someone turns it off.
function find(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

type SoundStore = { isOn: boolean; choose: (isOn: boolean) => void }

export const useSound = create<SoundStore>()((set) => ({
  isOn: find(),
  choose: (isOn) => {
    set({ isOn })
    setSound(isOn)
    // So you hear right away that it worked.
    if (isOn) playSound('catch')
    try {
      localStorage.setItem(KEY, isOn ? 'on' : 'off')
    } catch {
      // It's back on next time.
    }
  },
}))

setSound(useSound.getState().isOn)
