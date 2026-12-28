import type { CSSProperties } from 'react'
import styles from './AppIcon.module.css'
import type { App } from './apps'

type AppIconProps = { app: App; size: number }

// A lit glass tile. Always beside the name, so it's hidden from screen readers.
export function AppIcon({ app, size }: AppIconProps) {
  const Icon = app.icon
  const [top, bottom] = app.colors
  return (
    <span
      className={styles.icon}
      style={{ '--size': `${size}px`, '--top': top, '--bottom': bottom } as CSSProperties}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.58)} strokeWidth={size > 30 ? 1.9 : 2.3} />
    </span>
  )
}
