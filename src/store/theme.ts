import { create } from 'zustand'

// Night unless a coach picks something else. index.html reads this too, so the page opens in the right colors.
const KEY = 'ttg-theme'

export const THEMES = ['device', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

const deviceIsLight = window.matchMedia('(prefers-color-scheme: light)')

function read(): Theme {
  try {
    const saved = localStorage.getItem(KEY)
    return THEMES.find((theme) => theme === saved) ?? 'dark'
  } catch {
    return 'dark'
  }
}

// The colors themselves are in theme.css.
function paint(theme: Theme) {
  const root = document.documentElement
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
}

export const useTheme = create<ThemeStore>()((set) => ({
  theme: read(),
  choose: (theme) => {
    set({ theme })
    paint(theme)
    try {
      localStorage.setItem(KEY, theme)
      return true
    } catch {
      return false
    }
  },
}))

// Called once, when the app starts.
export function startTheme() {
  paint(useTheme.getState().theme)
  deviceIsLight.addEventListener('change', () => paint(useTheme.getState().theme))
}
