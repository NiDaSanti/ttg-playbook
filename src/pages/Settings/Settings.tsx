import { ArrowLeft, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { backend } from '../../account/backend'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { Stepper } from '../../components/Stepper/Stepper'
import ui from '../../components/ui/ui.module.css'
import { playsFor } from '../../data/book'
import { FORMATS, WIDTHS, formatOf } from '../../engine/league'
import { useAccount } from '../../store/account'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import { useSound } from '../../store/sound'
import { LOOKS, THEMES, useTheme, type Look, type Theme } from '../../store/theme'
import type { League } from '../../types/league'
import styles from './Settings.module.css'

const THEME_NAMES: Record<Theme, string> = {
  device: 'Auto',
  light: 'Light',
  dark: 'Dark',
}

const LOOK_NAMES: Record<Look, string> = {
  future: 'Future',
  classic: 'Windows 2000',
  developer: 'Developer',
}

// The rules the team plays by, and how the app looks. Every change is saved right away.
export function Settings() {
  const { league, change } = useLeague()
  const drafts = useCustomPlays((state) => state.drafts)
  const { theme, choose, look, chooseLook } = useTheme()
  const { isOn, choose: setSound } = useSound()
  const account = useAccount((state) => state.account)
  const [failed, setFailed] = useState(false)
  const update = (changes: Partial<League>) => setFailed(!change(changes))

  const { playersPerSide, firstDown, fieldWidth } = league
  const own = drafts.filter((draft) => draft.teamSize === playersPerSide).length
  const hidden = drafts.length - own

  return (
    <>
      <PageHeader
        start={
          <Link className={ui.iconButton} to="/" aria-label="Dashboard">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Settings"
        subtitle="Your league, looks and sound"
      >
        {backend && (
          <Link className={ui.button} to={account ? '/account' : '/sign-in'}>
            <UserRound size={18} aria-hidden /> {account ? 'Account' : 'Sign in'}
          </Link>
        )}
      </PageHeader>
      <main className={styles.page}>
        <div className={styles.presets} role="group" aria-label="Type of football">
          <h2 className={styles.label}>Start from</h2>
          {FORMATS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={styles.choice}
              aria-pressed={preset.id === formatOf(league)?.id && preset.league.firstDown === firstDown}
              onClick={() => update(preset.league)}
            >
              {preset.name}
            </button>
          ))}
        </div>
        <div className={styles.rules}>
          <Stepper
            label="Players on each side"
            value={playersPerSide}
            min={4}
            max={11}
            steps={[1]}
            onChange={(value) => update({ playersPerSide: value })}
          />
          <Stepper
            label="Yards for a first down"
            value={firstDown}
            min={5}
            max={50}
            onChange={(value) => update({ firstDown: value })}
          />
          <div role="group" aria-label="Field width">
            <h2 className={styles.label}>Field width, for new plays</h2>
            <div className={styles.widths}>
              {WIDTHS.map(({ name, width }) => (
                <button
                  key={width}
                  type="button"
                  className={styles.choice}
                  aria-pressed={width === fieldWidth}
                  onClick={() => update({ fieldWidth: width })}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <p className={styles.note} role="status">
            {failed
              ? "Your browser wouldn't save that change."
              : `${contents(playersPerSide, own, league.format)}${
                  hidden > 0
                    ? ` ${hidden} of your plays ${hidden === 1 ? 'is' : 'are'} for another team size, and ${hidden === 1 ? 'comes' : 'come'} back when you switch.`
                    : ''
                }`}
          </p>
        </div>
        <div className={styles.colors}>
          <h2 id="look" className={styles.label}>Look</h2>
          <div className={`${styles.widths} ${styles.looks} ${LOOKS.length > 2 ? styles.three : ''}`} role="group" aria-labelledby="look">
            {LOOKS.map((option) => (
              <button
                key={option}
                type="button"
                className={styles.choice}
                aria-pressed={option === look}
                onClick={() => setFailed(!chooseLook(option))}
              >
                {LOOK_NAMES[option]}
              </button>
            ))}
          </div>
          <h2 id="sound" className={styles.label}>Football sounds</h2>
          <div className={`${styles.widths} ${styles.looks}`} role="group" aria-labelledby="sound">
            {[true, false].map((option) => (
              <button key={String(option)} type="button" className={styles.choice} aria-pressed={option === isOn} onClick={() => setSound(option)}>
                {option ? 'On' : 'Off'}
              </button>
            ))}
          </div>
          <h2 id="colors" className={styles.label}>Colors</h2>
          <div className={`${styles.widths} ${styles.themes}`} role="group" aria-labelledby="colors">
            {THEMES.map((option) => (
              <button
                key={option}
                type="button"
                className={styles.choice}
                aria-pressed={option === theme}
                onClick={() => setFailed(!choose(option))}
              >
                {THEME_NAMES[option]}
              </button>
            ))}
          </div>
        </div>
      </main>
    </>
  )
}

function contents(teamSize: number, own: number, format?: string): string {
  const ours = playsFor(teamSize, [], format).length
  if (ours > 0) return `Your playbook has our ${ours} plays for ${teamSize} players${own ? ` and ${own} of yours` : ''}.`
  return own ? `Your playbook has ${own} of yours.` : `Draw your own for ${teamSize} players.`
}
