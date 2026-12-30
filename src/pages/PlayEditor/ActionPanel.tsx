import ui from '../../components/ui/ui.module.css'
import { FAKES, clearFake, fakeOn, fakerOf, fakersFor, isPlayAction, setPlayAction } from '../../engine/playAction'
import { quarterbackOf } from '../../engine/moves'
import type { DraftPlayer } from '../../types/draft'
import { Badge } from './Badge'
import styles from './Panel.module.css'

type ActionPanelProps = {
  players: DraftPlayer[]
  fieldWidth: number
  onPlayers: (players: DraftPlayer[]) => void
}

// Play action: who fakes the run, where they go, and what the quarterback does after.
export function ActionPanel({ players, fieldWidth, onPlayers }: ActionPanelProps) {
  const backs = fakersFor(players)
  const quarterback = quarterbackOf(players)
  const isOn = isPlayAction(players)
  const now = fakeOn(players, fieldWidth)
  const back = fakerOf(players) ?? backs[0]
  if (!back || !quarterback) return null
  const way = now?.way ?? (back.start.x > quarterback.start.x + 0.5 ? 'left' : 'right')
  const fake = now?.fake ?? FAKES[0]
  const hasRoute = players.some((player) => player.side === 'offense' && player.group !== 'QB' && player.id !== back.id && player.pathType === 'route' && player.points.length > 0)

  return (
    <>
      <div role="group" aria-label="Play action">
        <h2 className={styles.heading}>
          Play action <span>{isOn ? 'On' : 'Fake the run, then throw'}</span>
        </h2>
        <div className={styles.kinds}>
          {FAKES.map((option) => (
            <button key={option.name} type="button" className={styles.tile} aria-pressed={option === now?.fake} onClick={() => onPlayers(setPlayAction(players, back.id, option, way, fieldWidth))}>
              <strong>{option.name}</strong>
              {option.about}
            </button>
          ))}
        </div>
      </div>
      {isOn && (
        <>
          <div className={styles.setting}>
            <span>Fake</span>
            <div className={styles.segments} role="group" aria-label="Which way the fake goes">
              {(['left', 'right'] as const).map((option) => (
                <button key={option} type="button" className={styles.side} aria-pressed={now?.way === option} onClick={() => onPlayers(setPlayAction(players, back.id, fake, option, fieldWidth))}>
                  {option}
                </button>
              ))}
            </div>
          </div>
          {backs.length > 1 && (
            <div>
              <h2 className={styles.heading}>Who fakes it</h2>
              <div className={styles.chips} role="group" aria-label="Who fakes it">
                {backs.map((player) => (
                  <button key={player.id} type="button" className={styles.chip} aria-label={`${player.label} fakes it`} aria-pressed={player.id === back.id} onClick={() => onPlayers(setPlayAction(players, player.id, fake, way, fieldWidth))}>
                    <Badge player={player} />
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className={styles.about}>
            {hasRoute ? `${quarterback.label} fakes it to ${back.label}, then throws. Everyone else keeps their route.` : 'Now give someone a route, so there’s a pass to throw.'}
          </p>
          <button type="button" className={ui.button} onClick={() => onPlayers(clearFake(players))}>
            Take off the fake
          </button>
        </>
      )}
    </>
  )
}
