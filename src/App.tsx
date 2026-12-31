import { Outlet, ScrollRestoration, createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { DevBar } from './components/DevBar/DevBar'
import { Taskbar } from './components/Taskbar/Taskbar'
import { log } from './log'
import { Problem } from './pages/Problem'
import { loadTheRest, routes } from './pages/pages'
import { useTheme } from './store/theme'

function Layout() {
  const look = useTheme((state) => state.look)
  return (
    <>
      <Outlet />
      <Taskbar />
      {import.meta.env.DEV && look === 'developer' && <DevBar />}
      <ScrollRestoration />
    </>
  )
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    // For when the taskbar itself breaks. A page that breaks keeps the taskbar.
    errorElement: <Problem />,
    // The moment before the first page is here. The background is already up.
    HydrateFallback: () => null,
    children: [{ errorElement: <Problem />, children: routes }],
  },
])
loadTheRest()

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
