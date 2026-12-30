import { Pencil } from 'lucide-react'
import { useState } from 'react'
import ui from '../../components/ui/ui.module.css'
import { inOrder } from '../../engine/assignments'
import { LANDMARKS, hasLandmark, sendTo } from '../../engine/landmarks'
import { zonesOf } from '../../engine/zones'
import type { DraftPlayer } from '../../types/draft'
import type { Play } from '../../types/play'
import { Badge } from './Badge'
import styles from './Panel.module.css'

type ZonesPanelProps = {
  players: DraftPlayer[]
  play: Play
  fieldWidth: number
  onPlayers: (players: DraftPlayer[]) => void
  // Opens a defender, ready to trace a zone of any shape.
  onDraw: (player: DraftPlayer) => void
}

// Who has which zone: pick a defender, then where they go.
export function ZonesPanel({ players, play, fieldWidth, onPlayers, onDraw }: ZonesPanelProps) {
  const defense = inOrder(players.filter(({ side }) => side === 'defense'))
  const [pickedId, setPickedId] = useState<string>()
  // Linemen usually rush, so it starts with someone behind them.
  const picked = defense.find(({ id }) => id === pickedId) ?? defense.find(({ group }) => group !== 'DL') ?? defense[0]
  if (!picked) return null
  const zone = zonesOf(play).find(({ playerId }) => playerId === picked.id)
  const now = zone ? zone.name : picked.job === 'man' ? 'In man' : picked.job === 'rush' ? 'Rushing' : 'No job yet'

  function send(next: DraftPlayer) {
    onPlayers(players.map((player) => (player.id === next.id ? next : player)))
  }

  return (
    <>
      <div>
        <h2 className={styles.heading}>
          Who <span>{picked.label}: {now}</span>
        </h2>
        <div className={styles.chips} role="group" aria-label="Defender">
          {defense.map((player) => (
            <button key={player.id} type="button" className={styles.chip} aria-label={`Pick ${player.label}`} aria-pressed={player.id === picked.id} data-zoned={player.job === 'zone' || undefined} onClick={() => setPickedId(player.id)}>
              <Badge player={player} />
            </button>
          ))}
        </div>
      </div>
      {(['Underneath', 'Deep'] as const).map((row) => (
        <div key={row} role="group" aria-label={row}>
          <h2 className={styles.heading}>{row}</h2>
          <div className={styles.places}>
            {LANDMARKS.filter((landmark) => landmark.row === row).map((landmark) => {
              const holders = defense.filter((player) => hasLandmark(player, landmark, fieldWidth))
              return (
                <button key={landmark.id} type="button" className={styles.placeTile} aria-pressed={holders.includes(picked)} onClick={() => send(sendTo(picked, landmark, fieldWidth))}>
                  {landmark.title}
                  {holders.length > 0 && <b>{holders.map(({ label }) => label).join(' ')}</b>}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <button type="button" className={ui.button} onClick={() => onDraw(picked)}>
        <Pencil size={17} aria-hidden /> Draw a zone for {picked.label}
      </button>
    </>
  )
}
