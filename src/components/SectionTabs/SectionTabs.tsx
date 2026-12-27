import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import type { Section } from '../../data/book'
import styles from './SectionTabs.module.css'

// The divider tabs down the side of a binder. Each opens its section's first page.
export function SectionTabs({ sections, active }: { sections: Section[]; active: string }) {
  const tabs = useRef<HTMLElement>(null)

  // Phones can't fit every tab. Slides the row sideways without moving the page.
  useEffect(() => {
    const row = tabs.current
    const tab = row?.querySelector('[aria-current]')
    if (!row || !tab) return
    const from = row.getBoundingClientRect()
    const to = tab.getBoundingClientRect()
    row.scrollLeft += to.left + to.width / 2 - from.left - from.width / 2
  }, [active])

  return (
    <nav ref={tabs} className={styles.tabs} aria-label="Sections">
      {sections.map((section) => (
        <Link
          key={section.id}
          className={styles.tab}
          to={`/plays/${section.plays[0].id}`}
          aria-current={section.id === active ? 'true' : undefined}
        >
          {section.title}
        </Link>
      ))}
    </nav>
  )
}
