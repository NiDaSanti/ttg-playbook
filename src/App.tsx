import { Outlet, ScrollRestoration, createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Taskbar } from './components/Taskbar/Taskbar'
import { log } from './log'
import { CallSheet } from './pages/CallSheet/CallSheet'
import { GameDay } from './pages/GameDay/GameDay'
import { Home } from './pages/Home/Home'
import { NotFound } from './pages/NotFound'
import { EditorPage } from './pages/PlayEditor/EditorPage'
import { PlayList } from './pages/PlayList/PlayList'
import { PlayPage } from './pages/PlayViewer/PlayPage'
import { DrillPage } from './pages/Train/DrillPage'
import { Train } from './pages/Train/Train'
import { StepPage } from './pages/Step/StepPage'
import { Settings } from './pages/Settings/Settings'

function Layout() {
  return (
    <>
      <Outlet />
      <Taskbar />
      <ScrollRestoration />
    </>
  )
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/plays', element: <PlayList /> },
      { path: '/call-sheet', element: <CallSheet /> },
      { path: '/game-day', element: <GameDay /> },
      { path: '/train', element: <Train /> },
      { path: '/train/:kind', element: <DrillPage /> },
      { path: '/step', element: <StepPage /> },
      { path: '/settings', element: <Settings /> },
      { path: '/plays/new', element: <EditorPage /> },
      { path: '/plays/:id', element: <PlayPage /> },
      { path: '/plays/:id/edit', element: <EditorPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])

// Only the page's address. What comes after it can be a whole play.
let page = router.state.location.pathname
router.subscribe(({ location: { pathname } }) => {
  if (pathname === page) return
  page = pathname
  log('pageOpened', { page })
})

function App() {
  return <RouterProvider router={router} />
}

export default App
