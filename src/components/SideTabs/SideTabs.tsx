import type { ReactNode } from 'react'
import styles from './SideTabs.module.css'

type SideTabsProps<T extends string> = {
  label: string
  // Left out when none of them is showing.
  active?: T
  onChange: (side: T) => void
  tabs: { side: T; title: ReactNode }[]
}

export function SideTabs<T extends string>({
  label,
  active,
  onChange,
  tabs,
}: SideTabsProps<T>) {
  return (
    <div className={styles.tabs} role="group" aria-label={label}>
      {tabs.map(({ side, title }) => (
        <button
          key={side}
          type="button"
          aria-pressed={side === active}
          onClick={() => onChange(side)}
        >
          {title}
        </button>
      ))}
    </div>
  )
}
