import { RotateCw } from 'lucide-react'
import { useEffect } from 'react'
import { useRouteError } from 'react-router'
import { PageHeader } from '../components/PageHeader/PageHeader'
import ui from '../components/ui/ui.module.css'
import { log } from '../log'

// Shown instead of a page that broke or couldn't download. The rest of the app still works.
export function Problem() {
  const error = useRouteError()
  useEffect(() => log('pageFailed', { error: String(error) }), [error])
  return (
    <>
      <PageHeader title="This page didn’t open">
        <button type="button" className={`${ui.button} ${ui.primary}`} onClick={() => location.reload()}>
          <RotateCw size={17} aria-hidden /> Try again
        </button>
      </PageHeader>
      <main style={{ padding: 20 }}>Check your connection, then try again. What you saved is safe.</main>
    </>
  )
}
