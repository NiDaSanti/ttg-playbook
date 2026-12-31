import { Home, RotateCw } from 'lucide-react'
import { useEffect } from 'react'
import { useRouteError } from 'react-router'
import { PageHeader } from '../components/PageHeader/PageHeader'
import ui from '../components/ui/ui.module.css'
import { log } from '../log'
import { isMissingPage, shouldReload } from './missing'

// Shown instead of a page that broke or couldn't download. The rest of the app still works.
export function Problem() {
  const error = useRouteError()
  const isMissing = isMissingPage(error)
  useEffect(() => {
    log('pageFailed', { error: String(error) })
    // A tab left open since before an update asks for pages that are gone. The new ones come with a reload.
    if (isMissing && shouldReload()) location.reload()
  }, [error, isMissing])
  return (
    <>
      <PageHeader title={isMissing ? 'This page didn’t open' : 'Something went wrong here'}>
        <button type="button" className={`${ui.button} ${ui.primary}`} onClick={() => location.reload()}>
          <RotateCw size={17} aria-hidden /> Try again
        </button>
      </PageHeader>
      <main style={{ display: 'grid', gap: 16, justifyItems: 'start', padding: 20 }}>
        <p>
          {isMissing
            ? 'Check your connection, then try again. What you saved is safe.'
            : 'The app hit a problem showing this page. What you saved is safe. If trying again doesn’t help, the other pages still work.'}
        </p>
        {/* A plain link, so everything starts fresh. */}
        <a className={ui.button} href="/">
          <Home size={17} aria-hidden /> Dashboard
        </a>
      </main>
    </>
  )
}
