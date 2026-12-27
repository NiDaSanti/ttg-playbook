import type { ReactNode } from 'react'
import type { Side } from '../../types/play'
import styles from './SideTabs.module.css'

type SideTabsProps = {
  label: string
  active: Side
  onChange: (side: Side) => void
  tabs: { side: Side; title: ReactNode }[]
}

export function SideTabs({ label, active, onChange, tabs }: SideTabsProps) {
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
