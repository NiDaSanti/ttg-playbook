import {
  BookOpen,
  LayoutDashboard,
  PencilRuler,
  Settings,
  Target,
  Timer,
  type LucideIcon,
} from 'lucide-react'

export type App = {
  name: string
  to: string
  icon: LucideIcon
  // Top and bottom of its icon.
  colors: [string, string]
}

export const DASHBOARD: App = { name: 'Dashboard', to: '/', icon: LayoutDashboard, colors: ['#6fdcff', '#0b6aa6'] }

// The four things you do here, in the order you do them. Something new belongs inside one of
// these, so the menu stays short.
export const PLACES: App[] = [
  { name: 'Create', to: '/plays/new', icon: PencilRuler, colors: ['#ffb25e', '#c74a06'] },
  { name: 'Playbook', to: '/plays', icon: BookOpen, colors: ['#5fd894', '#0b6b41'] },
  { name: 'Practice', to: '/train', icon: Target, colors: ['#ff8a80', '#a81d2c'] },
  { name: 'Game Day', to: '/game-day', icon: Timer, colors: ['#ffdf6b', '#a96a00'] },
]

export const SETTINGS: App = { name: 'Settings', to: '/settings', icon: Settings, colors: ['#b9c9d6', '#465a6b'] }

// The part a page belongs to. Editing a play is the creator, though its address is in the
// playbook, the call sheet and player stats are for game day, and
// the account is opened from Settings.
export function appAt(path: string): App | undefined {
  if (path === '/') return DASHBOARD
  if (path === '/call-sheet' || path === '/stats') return appAt('/game-day')
  if (path === '/account') return SETTINGS
  const to = /^\/plays\/(new|[^/]+\/edit)$/.test(path) ? '/plays/new' : `/${path.split('/')[1]}`
  return [...PLACES, SETTINGS].find((app) => app.to === to)
}
