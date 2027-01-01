// Everything the app saves, and the name it's saved under. To save something new, add it here.
// Never change a name that's in use. People's plays are under it.

// The coach's work. With accounts, this is what follows them to another device.
const WORK = {
  plays: 'ttg-my-plays',
  formations: 'ttg-my-formations',
  routes: 'ttg-my-routes',
  results: 'ttg-results',
  reps: 'ttg-reps',
  // Who practices on this device.
  teammates: 'ttg-teammates',
  games: 'ttg-games',
  // Kicks, penalties, timeouts and quarters.
  gameEvents: 'ttg-game-events',
  // Which player stats to keep.
  tracking: 'ttg-tracking',
  // What was deleted, so a server can be told. See syncedList.ts.
  deleted: 'ttg-deleted',
  badges: 'ttg-badges',
  league: 'ttg-league',
  starred: 'ttg-starred',
  sheets: 'ttg-sheets',
}

// Only about this device, so it stays here.
const DEVICE = {
  unfinished: 'ttg-unfinished',
  // Who is signed in, while there's only a pretend server. See src/account.
  account: 'ttg-account',
  mySpot: 'ttg-my-spot',
  // The position and the plays picked on the Practice page.
  practice: 'ttg-practice',
  // Where the game is up to, so leaving Game Day for a moment doesn't lose it.
  game: 'ttg-game',
  // How the call sheet and wristbands were printed last time.
  print: 'ttg-print',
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
