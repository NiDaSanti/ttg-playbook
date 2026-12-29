import type { SavedName } from './keys'

export type Disk = {
  read: (name: SavedName) => string | null
  // Returns false if the browser refused to save.
  write: (name: SavedName, value: string) => boolean
}

// Changes what's saved from one version to the next, and returns false if it couldn't.
type Upgrade = (disk: Disk) => boolean

// Add one when saved things change in a way the old ones can't be read. A new field that can
// be left out doesn't need one. Only ever add to the end, since each runs once on every device.
export const UPGRADES: Upgrade[] = []

// Runs the ones this device hasn't had. If one fails it stops there, and tries again next time.
export function upgrade(disk: Disk, steps = UPGRADES) {
  const saved = disk.read('version')
  // Everything saved before there were versions is version 1.
  const from = Math.max(1, Math.floor(Number(saved)) || 1)
  let version = from
  for (const step of steps.slice(from - 1)) {
    try {
      if (!step(disk)) break
    } catch {
      break
    }
    version++
  }
  if (String(version) !== saved) disk.write('version', String(version))
}
