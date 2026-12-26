import type { ReactNode } from 'react'
import styles from './PageHeader.module.css'

type PageHeaderProps = {
  // The back or close button.
  start?: ReactNode
  title: ReactNode
  subtitle?: string
  // Buttons on the right.
  children?: ReactNode
}

export function PageHeader({ start, title, subtitle, children }: PageHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        {start}
        <div className={styles.titles}>
          <h1 className={styles.title}>{title}</h1>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {children}
      </div>
    </header>
  )
}
