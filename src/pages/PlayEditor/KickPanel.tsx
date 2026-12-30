import { KICK_NAMES } from '../../engine/kicks'
import { describeOutcome, runSpecial } from '../../engine/matchup'
import type { DraftPlayer } from '../../types/draft'
import type { Kick, Play } from '../../types/play'
import { Badge } from './Badge'
import styles from './Panel.module.css'

type KickPanelProps = {
  players: DraftPlayer[]
  kick: Kick
  play: Play
  fieldWidth: number
  onKick: (kick: Kick) => void
}

const ACROSS = [
  { name: 'Left', at: 0.17 },
  { name: 'Middle', at: 0.5 },
  { name: 'Right', at: 0.83 },
]

// The kick itself: who kicks it, who catches it, and where it comes down.
export function KickPanel({ players, kick, play, fieldWidth, onKick }: KickPanelProps) {
  const isGoal = kick.type === 'field-goal'
  const kickers = players.filter(({ side, group }) => side === 'offense' && (group === 'QB' || group === 'RB'))
  const returners = players.filter(({ side, group }) => side === 'defense' && group === 'DB').sort((a, b) => b.start.y - a.start.y)
  const spots = ACROSS.map(({ name, at }) => ({ name, x: Math.round(at * fieldWidth * 2) / 2 }))
  const outcome = runSpecial(play)?.outcome

  const renderChips = (title: string, group: DraftPlayer[], value: string | undefined, onPick: (id: string) => void) => (
    <div>
      <h2 className={styles.heading}>{title}</h2>
      <div className={styles.chips} role="group" aria-label={title}>
        {group.map((player) => (
          <button key={player.id} type="button" className={styles.chip} aria-label={`${title}: ${player.label}`} aria-pressed={player.id === value} onClick={() => onPick(player.id)}>
            <Badge player={player} />
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <>
      {outcome && (
        <p className={styles.result} role="status">
          <strong>{KICK_NAMES[kick.type]}</strong>
          {describeOutcome(outcome, play.name, play.name)}
        </p>
      )}
      <div className={styles.setting}>
        <span>Team</span>
        <div className={styles.segments} role="group" aria-label="Your team">
          {(['offense', 'defense'] as const).map((side) => (
            <button key={side} type="button" aria-pressed={kick.side === side} onClick={() => onKick({ ...kick, side })}>
              {side === 'offense' ? 'Kicking' : isGoal ? 'Rushing' : 'Receiving'}
            </button>
          ))}
        </div>
      </div>
      {renderChips('Who kicks it', kickers, kick.by, (by) => onKick({ ...kick, by }))}
      {!isGoal && kick.type !== 'onside' && renderChips('Who catches it', returners, kick.returner, (returner) => onKick({ ...kick, returner: returner === kick.returner ? undefined : returner }))}
      {!isGoal && (
        <div>
          <div className={styles.setting}>
            <span>Kick it</span>
            <div className={styles.segments} role="group" aria-label="Where to kick it">
              {spots.map(({ name, x }) => (
                <button key={name} type="button" aria-pressed={Math.abs(kick.to.x - x) < 1} onClick={() => onKick({ ...kick, to: { ...kick.to, x } })}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          <p className={`${styles.about} ${styles.far}`}>Or drag the yellow target to where it should come down.</p>
        </div>
      )}
    </>
  )
}
