import { create } from 'zustand'
import { playSound, setSound } from '../sound/player'
import { disk } from '../storage/disk'

type SoundStore = { isOn: boolean; choose: (isOn: boolean) => void }

export const useSound = create<SoundStore>()((set) => ({
  // On until someone turns it off.
  isOn: disk.read('sound') !== 'off',
  choose: (isOn) => {
    set({ isOn })
    setSound(isOn)
    // So you hear right away that it worked.
    if (isOn) playSound('catch')
    disk.write('sound', isOn ? 'on' : 'off')
  },
}))
