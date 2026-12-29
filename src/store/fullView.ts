import { create } from 'zustand'
import { log } from '../log'

// Full view gives the whole screen to the app and puts the taskbar away. theme.css and
// PlayPage.module.css do the hiding. iPhones can't hide the browser's own bars, so there
// it only does our part.
type FullViewStore = {
  isFull: boolean
  toggle: () => void
}

function paint(isFull: boolean) {
  document.documentElement.toggleAttribute('data-full', isFull)
}

export const useFullView = create<FullViewStore>()((set, get) => ({
  isFull: false,
  toggle: () => {
    const isFull = !get().isFull
    set({ isFull })
    paint(isFull)
    log('fullView', { isFull })
    // A browser that refuses still gets our part.
    if (isFull) document.documentElement.requestFullscreen?.().catch(() => {})
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  },
}))

// Called once, when the app starts. Escape leaves full screen without telling us any other way.
export function watchFullView() {
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) return
    useFullView.setState({ isFull: false })
    paint(false)
  })
}
