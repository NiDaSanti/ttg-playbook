import { createElement, type ComponentType } from 'react'
import { matchPath } from 'react-router'

// Every page, and the address it's at. Each one is its own download, so adding a page doesn't
// make the others slower to open.
const PAGES: { path: string; file: string; load: () => Promise<ComponentType> }[] = [
  { path: '/', file: 'Home/Home', load: async () => (await import('./Home/Home')).Home },
  { path: '/plays', file: 'PlayList/PlayList', load: async () => (await import('./PlayList/PlayList')).PlayList },
  { path: '/plays/new', file: 'PlayEditor/PlayEditor', load: editor },
  { path: '/plays/:id', file: 'PlayViewer/PlayPage', load: async () => (await import('./PlayViewer/PlayPage')).PlayPage },
  { path: '/plays/:id/edit', file: 'PlayEditor/PlayEditor', load: editor },
  { path: '/train', file: 'Train/Train', load: async () => (await import('./Train/Train')).Train },
  { path: '/train/report', file: 'Train/Report', load: async () => (await import('./Train/Report')).Report },
  { path: '/train/:kind', file: 'Train/DrillPage', load: async () => (await import('./Train/DrillPage')).DrillPage },
  { path: '/step', file: 'Step/StepPage', load: async () => (await import('./Step/StepPage')).StepPage },
  { path: '/game-day', file: 'GameDay/GameDay', load: async () => (await import('./GameDay/GameDay')).GameDay },
  { path: '/call-sheet', file: 'CallSheet/CallSheet', load: async () => (await import('./CallSheet/CallSheet')).CallSheet },
  { path: '/stats', file: 'Stats/Stats', load: async () => (await import('./Stats/Stats')).Stats },
  { path: '/settings', file: 'Settings/Settings', load: async () => (await import('./Settings/Settings')).Settings },
  { path: '/sign-in', file: 'SignIn/SignIn', load: async () => (await import('./SignIn/SignIn')).SignIn },
  { path: '/account', file: 'Account/AccountPage', load: async () => (await import('./Account/AccountPage')).AccountPage },
  { path: '*', file: 'NotFound', load: async () => (await import('./NotFound')).NotFound },
]

async function editor() {
  return (await import('./PlayEditor/EditorPage')).EditorPage
}

// Which file to open to change the page at this address. The first match wins, so '/plays/new'
// comes before '/plays/:id'.
export const fileFor = (address: string) =>
  `src/pages/${PAGES.find(({ path }) => matchPath(path, address))?.file}.tsx`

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
