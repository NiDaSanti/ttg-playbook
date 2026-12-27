import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { Stepper } from '../../components/Stepper/Stepper'
import ui from '../../components/ui/ui.module.css'
import { ELEVEN, PRESETS, WIDTHS, isSameLeague } from '../../engine/league'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import type { League } from '../../types/league'
import styles from './Settings.module.css'

// The rules the team plays by. Every change is saved right away.
export function Settings() {
  const { league, change } = useLeague()
  const drafts = useCustomPlays((state) => state.drafts)
  const [failed, setFailed] = useState(false)
  const update = (changes: Partial<League>) => setFailed(!change(changes))

  const { playersPerSide, firstDown, fieldWidth } = league
  const own = drafts.filter((draft) => draft.teamSize === playersPerSide).length
  const hidden = drafts.length - own

  return (
    <>
      <PageHeader
        start={
          <Link className={`${ui.iconButton} ${ui.plain}`} to="/" aria-label="Dashboard">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Settings"
        subtitle="How your league plays"
      />
      <main className={styles.page}>
        <div className={styles.presets} role="group" aria-label="Type of football">
          <h2 className={styles.label}>Start from</h2>
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              className={styles.choice}
              aria-pressed={isSameLeague(preset.league, league)}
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
              : `${contents(playersPerSide, own)}${
                  hidden > 0
                    ? ` ${hidden} of your plays ${hidden === 1 ? 'is' : 'are'} for another team size, and ${hidden === 1 ? 'comes' : 'come'} back when you switch.`
                    : ''
                }`}
          </p>
        </div>
      </main>
    </>
  )
}

function contents(teamSize: number, own: number): string {
  if (teamSize === ELEVEN) return `Your playbook has our 20 plays${own ? ` and ${own} of yours` : ''}.`
  const yours = own ? `Your playbook has ${own} of yours.` : `Draw your own for ${teamSize} players.`
  return `Our 20 plays need 11 players, so they're put away. ${yours}`
}
