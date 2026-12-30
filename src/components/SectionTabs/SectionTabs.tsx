import { Link } from 'react-router'
import type { Section } from '../../data/book'
import { useSlideToCurrent } from '../useSlideToCurrent'
import styles from './SectionTabs.module.css'

// The divider tabs down the side of a binder. Each opens its section's first page.
export function SectionTabs({ sections, active }: { sections: Section[]; active: string }) {
  const tabs = useSlideToCurrent(active)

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
