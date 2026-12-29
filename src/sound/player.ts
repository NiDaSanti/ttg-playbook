import { makeSounds, type SoundName } from './sounds'

// The one set of speakers for the whole app. Browsers keep sound off until the first tap, so
// it's switched on there, and sounds that can't be heard yet are skipped instead of piling up.

type Speakers = { context: AudioContext; master: GainNode; play: ReturnType<typeof makeSounds> }

// A sound later than this, in milliseconds, is worse than none.
const PATIENCE = 250
// Getting the speakers ready freezes the page for a moment, so it's done once the app is up
// instead of on the first tap. In milliseconds.
const SETTLED = 1000

let speakers: Speakers | undefined
let isOn = false

function open(): Speakers | undefined {
  if (speakers || typeof AudioContext === 'undefined') return speakers
  try {
    const context = new AudioContext()
    const master = context.createGain()
    master.gain.value = isOn ? 0.8 : 0
    master.connect(context.destination)
    speakers = { context, master, play: makeSounds(context, master) }
  } catch {
    // No sound on this device. Everything else still works.
  }
  return speakers
}

export function setSound(next: boolean) {
  isOn = next
  if (next) wake()
  speakers?.master.gain.setTargetAtTime(next ? 0.8 : 0, speakers.context.currentTime, 0.02)
}

function wake() {
  if (!isOn || document.hidden) return
  const context = open()?.context
  if (context && context.state !== 'running') context.resume().catch(() => {})
}

// Right now, or in a moment if the first tap is still switching the sound on.
function whenAwake(run: (ready: Speakers) => void) {
  if (!isOn || !speakers || document.hidden) return
  const ready = speakers
  if (ready.context.state === 'running') return run(ready)
  const asked = performance.now()
  ready.context.resume().then(() => {
    if (performance.now() - asked < PATIENCE) run(ready)
  }, () => {})
}

// Called once, when the app starts, with whether sound was left on.
export function watchSound(startsOn: boolean) {
  isOn = startsOn
  setTimeout(() => isOn && open(), SETTLED)
  for (const kind of ['pointerdown', 'pointerup', 'keydown'] as const) document.addEventListener(kind, wake, { capture: true, passive: true })
  // Lets the speakers go while nobody is looking.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) speakers?.context.suspend().catch(() => {})
    else if (speakers) wake()
  })
}

export function playSound(name: SoundName) {
  whenAwake(({ play }) => play(name))
}
