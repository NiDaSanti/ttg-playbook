import {
  BookOpen,
  ClipboardList,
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

// Every part of the app, in the order the Start menu and the desktop list them.
export const APPS: App[] = [
  { name: 'Playbook', to: '/plays', icon: BookOpen, colors: ['#5fd894', '#0b6b41'] },
  { name: 'Play Creator', to: '/plays/new', icon: PencilRuler, colors: ['#ffb25e', '#c74a06'] },
  { name: 'Practice', to: '/train', icon: Target, colors: ['#ff8a80', '#a81d2c'] },
  { name: 'Game Day', to: '/game-day', icon: Timer, colors: ['#ffdf6b', '#a96a00'] },
  { name: 'Call Sheet', to: '/call-sheet', icon: ClipboardList, colors: ['#c4a8ff', '#5b32ad'] },
  { name: 'Settings', to: '/settings', icon: Settings, colors: ['#b9c9d6', '#465a6b'] },
]

// The part a page belongs to. Editing a play is the creator, though its address is in the playbook.
export function appAt(path: string): App | undefined {
  if (path === '/') return DASHBOARD
  const to = /^\/plays\/(new|[^/]+\/edit)$/.test(path) ? '/plays/new' : `/${path.split('/')[1]}`
  return APPS.find((app) => app.to === to)
}
