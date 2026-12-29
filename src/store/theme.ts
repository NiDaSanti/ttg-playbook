import { create } from 'zustand'
import { log } from '../log'
import { disk } from '../storage/disk'

export const THEMES = ['device', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

// Two whole designs. Each one comes in light and dark.
export const LOOKS = ['future', 'classic'] as const
export type Look = (typeof LOOKS)[number]

const deviceIsLight = window.matchMedia('(prefers-color-scheme: light)')

// Night unless a coach picks something else. index.html reads these too, so the page opens in the right colors.
function read(): Theme {
  const saved = disk.read('theme')
  return THEMES.find((theme) => theme === saved) ?? 'dark'
}

const readLook = (): Look => (disk.read('look') === 'classic' ? 'classic' : 'future')

// The colors themselves are in theme.css.
function paint(theme: Theme, look: Look) {
  const root = document.documentElement
  root.dataset.look = look
  root.dataset.theme = theme === 'device' ? (deviceIsLight.matches ? 'light' : 'dark') : theme
  // Colors the browser's own bars to match.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--color-bar').trim())
}

type ThemeStore = {
  theme: Theme
  // Returns false if the browser refused to save. The colors change either way.
  choose: (theme: Theme) => boolean
  look: Look
  chooseLook: (look: Look) => boolean
}

export const useTheme = create<ThemeStore>()((set, get) => ({
  theme: read(),
  look: readLook(),
  choose: (theme) => {
    set({ theme })
    paint(theme, get().look)
    log('themeChanged', { theme })
    return disk.write('theme', theme)
  },
  chooseLook: (look) => {
    set({ look })
    paint(get().theme, look)
    log('lookChanged', { look })
    return disk.write('look', look)
  },
}))

// Called once, when the app starts.
export function startTheme() {
  const repaint = () => paint(useTheme.getState().theme, useTheme.getState().look)
  repaint()
  deviceIsLight.addEventListener('change', repaint)
}
