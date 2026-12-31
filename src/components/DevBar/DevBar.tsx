import { Code } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useLocation } from 'react-router'
import { fileFor } from '../../pages/pages'
import styles from './DevBar.module.css'

// The layouts the app switches between, by the same rules the styles use. The first that fits wins.
const LAYOUTS = [
  ['Phone, sideways', '(orientation: landscape) and (max-height: 500px)'],
  ['Side by side', '(min-width: 900px) and (min-height: 501px) and (orientation: landscape)'],
  ['Tablet', '(min-width: 700px) and (min-height: 501px)'],
  ['Phone', 'all'],
] as const

const onResize = (tell: () => void) => {
  window.addEventListener('resize', tell)
  return () => window.removeEventListener('resize', tell)
}
const screenNow = () => {
  const layout = LAYOUTS.find(([, rule]) => window.matchMedia(rule).matches)?.[0]
  const input = window.matchMedia('(hover: hover) and (pointer: fine)').matches ? 'Mouse' : 'Touch'
  return `${window.innerWidth} × ${window.innerHeight}|${layout}|${input}`
}

// Along the bottom of the Developer look: which file this page is, and which layout is showing.
// Only there while running `npm run dev`.
export function DevBar() {
  const { pathname } = useLocation()
  const file = fileFor(pathname)
  const facts = useSyncExternalStore(onResize, screenNow).split('|')
  return (
    <aside className={styles.bar} aria-label="Developer">
      {/* Vite answers this address by opening the file in the editor that's running. */}
      <button
        type="button"
        data-sound="none"
        title="Open this file in your editor"
        onClick={() => void fetch(`/__open-in-editor?file=${encodeURIComponent(file)}`).catch(() => {})}
      >
        <Code size={13} aria-hidden /> <span>{file}</span>
      </button>
      {facts.map((fact) => (
        <span key={fact} className={styles.fact}>
          {fact}
        </span>
      ))}
    </aside>
  )
}
