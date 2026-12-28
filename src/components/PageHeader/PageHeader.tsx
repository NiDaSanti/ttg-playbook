import type { ReactNode } from 'react'
import styles from './PageHeader.module.css'

type PageHeaderProps = {
  // The back or close button.
  start?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  // Hidden on narrow screens, where there's no room for it.
  info?: ReactNode
  // Buttons on the right.
  children?: ReactNode
}

export function PageHeader({ start, title, subtitle, info, children }: PageHeaderProps) {
  return (
    <header className={`night ${styles.header}`}>
      <div className={styles.inner}>
        {start}
        <div className={styles.titles}>
          <h1 className={styles.title}>{title}</h1>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {info && <div className={styles.info}>{info}</div>}
        {children}
      </div>
    </header>
  )
}
