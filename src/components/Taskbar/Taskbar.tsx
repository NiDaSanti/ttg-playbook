import { SwatchBook } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useTheme } from '../../store/theme'
import { AppIcon } from '../AppIcon/AppIcon'
import { APPS, DASHBOARD, appAt } from '../AppIcon/apps'
import { FullViewButton } from '../FullViewButton'
import styles from './Taskbar.module.css'

const MENU = 'start-menu'
// Settings is only in the Start menu, to leave room.
const ON_BAR = APPS.filter(({ name }) => name !== 'Settings')

// The way around the app, along the bottom of every page.
export function Taskbar() {
  const current = appAt(useLocation().pathname)
  const menu = useRef<HTMLElement>(null)
  const { look, chooseLook } = useTheme()
  const close = () => menu.current?.hidePopover()

  return (
    <>
      <nav className={styles.bar} aria-label="Taskbar">
        <button type="button" className={styles.start} popoverTarget={MENU}>
          <Pylon /> Start
        </button>
        <div className={styles.apps}>
          {ON_BAR.map((app) => (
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
      {/* The browser closes it on Escape or a tap anywhere else. */}
      <nav ref={menu} id={MENU} popover="auto" className={styles.menu} aria-label="Start menu">
        <p className={styles.banner} aria-hidden="true">
          T.T.G <span>Playbook</span>
        </p>
        <ul>
          {[DASHBOARD, ...APPS].map((app) => (
            <li key={app.to}>
              <Link to={app.to} onClick={close} aria-current={app === current ? 'page' : undefined}>
                <AppIcon app={app} size={32} /> {app.name}
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" className={styles.look} onClick={() => chooseLook(look === 'future' ? 'classic' : 'future')}>
          <SwatchBook size={20} aria-hidden /> {look === 'future' ? 'Windows 2000 look' : 'Future look'}
        </button>
      </nav>
    </>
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

// An end zone pylon, leaning the way the play is going.
function Pylon() {
  return (
    <svg width="14" height="20" viewBox="0 0 14 20" aria-hidden="true">
      <path fill="#ff7a1a" d="M5.6 1H13L8.4 19H1z" />
    </svg>
  )
}
