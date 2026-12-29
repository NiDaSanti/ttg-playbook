import { log } from '../log'
import { KEYS, type SavedName } from './keys'
import { upgrade, type Disk } from './upgrades'

// The only file that talks to the browser's storage. The rest of the app asks for things by
// name, so moving to a bigger place, or copying to a server, is a change here and nowhere else.
export const disk: Disk = {
  read(name) {
    try {
      return localStorage.getItem(KEYS[name])
    } catch {
      return null
    }
  },
  write(name, value) {
    try {
      localStorage.setItem(KEYS[name], value)
      return true
    } catch {
      log('saveRefused', { list: KEYS[name] })
      return false
    }
  },
}

// Keeps something we can't read, so the next save doesn't wipe it out.
export function backUp(name: SavedName, raw: string) {
  log('itemsUnreadable', { list: KEYS[name] })
  try {
    localStorage.setItem(`${KEYS[name]}-backup`, raw)
  } catch {
    // Storage is full or blocked. Nothing more to do.
  }
}

// Calls back when this was changed somewhere else, like another tab.
export function watch(name: SavedName, onChange: () => void) {
  if (typeof window === 'undefined') return
  window.addEventListener('storage', ({ key }) => {
    // No key means all of it was cleared.
    if (key === KEYS[name] || key === null) onChange()
  })
}

// Before anything is read, because the stores read as soon as they load.
upgrade(disk)
