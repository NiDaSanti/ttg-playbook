import type { ReactNode } from 'react'
import { FullViewButton } from '../FullViewButton'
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

// The title bar of the window that fills the screen.
export function PageHeader({ start, title, subtitle, info, children }: PageHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        {start}
        <div className={styles.titles}>
          <h1 className={styles.title}>{title}</h1>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {info && <div className={styles.info}>{info}</div>}
        {children}
        <FullViewButton className={styles.full} />
      </div>
    </header>
  )
}
