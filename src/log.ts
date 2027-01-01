// Messages about what the app is doing, for whoever is building it. To see them, open the
// browser's console (Option + Command + J in Chrome) while running `npm run dev`. The finished
// app stays quiet, and nothing is sent anywhere.

type Area = 'App' | 'Settings' | 'Storage' | 'Creator' | 'Playback' | '3D' | 'Practice'
type Level = 'info' | 'warn' | 'error'

// Every message there is. To add one, give it a line here, then call log() where it happens.
export const MESSAGES = {
  appStarted: [1, 'App', 'The app started'],
  pageOpened: [2, 'App', 'Opened a page'],
  fullView: [3, 'App', 'Full view switched'],
  lookChanged: [4, 'Settings', 'Look changed'],
  themeChanged: [5, 'Settings', 'Light or dark changed'],
  leagueChanged: [6, 'Settings', 'Football rules changed'],
  speedChanged: [7, 'Settings', 'Playback speed changed'],
  listSaved: [8, 'Storage', 'Saved in this browser'],
  saveRefused: [9, 'Storage', 'The browser refused to save', 'warn'],
  itemsUnreadable: [10, 'Storage', 'Some saved things couldn’t be read, so a backup was kept', 'warn'],
  playerPlaced: [11, 'Creator', 'Placed a player'],
  playerPicked: [12, 'Creator', 'Picked a player'],
  playerChanged: [13, 'Creator', 'Changed a player'],
  playersChanged: [14, 'Creator', 'Changed several players at once'],
  undone: [15, 'Creator', 'Undo or redo'],
  flipped: [16, 'Creator', 'Flipped the play'],
  runStarted: [17, 'Creator', 'Running the play on the field'],
  runStopped: [18, 'Creator', 'Stopped running the play'],
  playSaved: [19, 'Creator', 'Saved the play'],
  playNotSaved: [20, 'Creator', 'The play wasn’t saved', 'warn'],
  playbackStarted: [21, 'Playback', 'The play is moving'],
  playbackEnded: [22, 'Playback', 'The play is over'],
  stageReady: [23, '3D', '3D is ready'],
  stageFailed: [24, '3D', '3D couldn’t open', 'error'],
  repAnswered: [25, 'Practice', 'Answered a rep'],
  pageFailed: [26, 'App', 'A page didn’t open', 'error'],
  signedIn: [27, 'App', 'Signed in'],
  signedOut: [28, 'App', 'Signed out'],
  playerMoving: [29, 'Creator', 'Moving a player'],
  playerMoved: [30, 'Creator', 'Moved a player'],
} as const satisfies Record<string, readonly [number, Area, string, Level?]>

const COLORS: Record<Area, string> = {
  App: '#8b95a1', Settings: '#a78bfa', Storage: '#2fa866', Creator: '#f2690c', Playback: '#1d9fd1', '3D': '#d6489b', Practice: '#c99400',
}
// React runs some things twice while developing. The second one isn't news.
const TWICE = 50
const isOn = import.meta.env.DEV && import.meta.env.MODE !== 'test'
let last = { line: '', at: 0 }

export function log(name: keyof typeof MESSAGES, details?: Record<string, unknown>) {
  if (!isOn) return
  const [number, area, text, level = 'info']: readonly [number, Area, string, Level?] = MESSAGES[name]
  const line = `${number} ${JSON.stringify(details)}`
  const at = performance.now()
  if (line === last.line && at - last.at < TWICE) return
  last = { line, at }
  console[level](`%cTTG ${String(number).padStart(2, '0')} ${area}%c ${text}`, `color: ${COLORS[area]}; font-weight: bold`, '', ...(details ? [details] : []))
}
