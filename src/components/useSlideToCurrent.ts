import { useEffect, useRef } from 'react'

// Phones can't fit every tab in a row. Slides the row sideways to the current one without
// moving the page.
export function useSlideToCurrent(active: string) {
  const tabs = useRef<HTMLElement>(null)
  useEffect(() => {
    const row = tabs.current
    const tab = row?.querySelector('[aria-current]')
    if (!row || !tab) return
    const from = row.getBoundingClientRect()
    const to = tab.getBoundingClientRect()
    row.scrollLeft += to.left + to.width / 2 - from.left - from.width / 2
  }, [active])
  return tabs
}
