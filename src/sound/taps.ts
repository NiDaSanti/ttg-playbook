import { playSound } from './player'
import type { SoundName } from './sounds'

// What a tap here sounds like, or nothing if it isn't something you press.
export function soundOf(target: { closest: (selector: string) => unknown }): SoundName | undefined {
  // Buttons that do something special say so with `data-sound`.
  if (target.closest('[data-sound=whistle]:not(:disabled)')) return 'whistle'
  if (target.closest('[data-sound=none]')) return undefined
  if (target.closest('a[href]')) return 'pads'
  if (target.closest('button:not(:disabled)')) return 'catch'
}

// Called once, when the app starts. It listens to the whole page, so new buttons and links have
// sound without doing anything. A click counts keyboards too, and leaves out scrolling.
export function watchTaps() {
  const listen = { capture: true, passive: true }
  document.addEventListener('click', ({ target }) => {
    const sound = target instanceof Element && soundOf(target)
    if (sound) playSound(sound)
  }, listen)
  // Picking from a list.
  document.addEventListener('change', ({ target }) => {
    if (target instanceof HTMLSelectElement) playSound('catch')
  }, listen)
}
