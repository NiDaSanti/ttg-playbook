import { createElement, type ComponentType } from 'react'

// Every page, and the address it's at. Each one is its own download, so adding a page doesn't
// make the others slower to open.
const PAGES: { path: string; load: () => Promise<ComponentType> }[] = [
  { path: '/', load: async () => (await import('./Home/Home')).Home },
  { path: '/plays', load: async () => (await import('./PlayList/PlayList')).PlayList },
  { path: '/plays/new', load: editor },
  { path: '/plays/:id', load: async () => (await import('./PlayViewer/PlayPage')).PlayPage },
  { path: '/plays/:id/edit', load: editor },
  { path: '/train', load: async () => (await import('./Train/Train')).Train },
  { path: '/train/:kind', load: async () => (await import('./Train/DrillPage')).DrillPage },
  { path: '/step', load: async () => (await import('./Step/StepPage')).StepPage },
  { path: '/game-day', load: async () => (await import('./GameDay/GameDay')).GameDay },
  { path: '/call-sheet', load: async () => (await import('./CallSheet/CallSheet')).CallSheet },
  { path: '/settings', load: async () => (await import('./Settings/Settings')).Settings },
  { path: '*', load: async () => (await import('./NotFound')).NotFound },
]

async function editor() {
  return (await import('./PlayEditor/EditorPage')).EditorPage
}

export const routes = PAGES.map(({ path, load }) => ({
  path,
  lazy: async () => {
    const Page = await load()
    return { element: createElement(Page) }
  },
}))

// Gets the other pages once the first one is up, so they open right away and still open if the
// signal drops. One that fails is tried again when it's opened.
export function loadTheRest() {
  setTimeout(() => PAGES.forEach(({ load }) => load().catch(() => {})), 1500)
}
