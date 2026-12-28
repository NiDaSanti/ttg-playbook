import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { AppIcon } from '../AppIcon/AppIcon'
import { APPS, DASHBOARD, appAt } from '../AppIcon/apps'
import { FullViewButton } from '../FullViewButton'
import styles from './Taskbar.module.css'

// The way around the app, along the bottom of every page.
export function Taskbar() {
  const current = appAt(useLocation().pathname)

  return (
    <nav className={styles.bar} aria-label="Taskbar">
      <div className={styles.apps}>
        {[DASHBOARD, ...APPS].map((app) => (
          <Link
            key={app.to}
            to={app.to}
            className={styles.app}
            aria-label={app.name}
            aria-current={app === current ? 'page' : undefined}
          >
            <AppIcon app={app} size={24} />
            <span className={styles.name}>{app.name}</span>
          </Link>
        ))}
      </div>
      <Clock />
      <FullViewButton className={styles.full} />
    </nav>
  )
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5000)
    return () => clearInterval(timer)
  }, [])
  return (
    <time className={styles.clock}>
      {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
    </time>
  )
}
