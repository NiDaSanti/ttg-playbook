// Everything the app saves, and the name it's saved under. To save something new, add it here.
// Never change a name that's in use. People's plays are under it.

// The coach's work. With accounts, this is what follows them to another device.
const WORK = {
  plays: 'ttg-my-plays',
  formations: 'ttg-my-formations',
  routes: 'ttg-my-routes',
  results: 'ttg-results',
  reps: 'ttg-reps',
  badges: 'ttg-badges',
  league: 'ttg-league',
  starred: 'ttg-starred',
}

// Only about this device, so it stays here.
const DEVICE = {
  unfinished: 'ttg-unfinished',
  mySpot: 'ttg-my-spot',
  // index.html reads these two by name, before the app has loaded.
  theme: 'ttg-theme',
  look: 'ttg-look',
  sky: 'ttg-sky',
  sound: 'ttg-sound',
  // Which upgrades have been done. See upgrades.ts.
  version: 'ttg-version',
}

export const KEYS = { ...WORK, ...DEVICE }
export type SavedName = keyof typeof KEYS
