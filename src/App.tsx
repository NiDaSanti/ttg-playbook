import { Outlet, ScrollRestoration, createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Taskbar } from './components/Taskbar/Taskbar'
import { log } from './log'
import { Problem } from './pages/Problem'
import { loadTheRest, routes } from './pages/pages'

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
