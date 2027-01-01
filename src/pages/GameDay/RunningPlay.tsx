import { RotateCcw } from 'lucide-react'
import { useMemo } from 'react'
import { BallMarker } from '../../components/BallMarker/BallMarker'
import { Field } from '../../components/Field/Field'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { PlayerPaths } from '../../components/PlayerPaths/PlayerPaths'
import { standardView } from '../../engine/coords'
import type { GameField, Placed } from '../../engine/drive'
import { playersToWatch } from '../../engine/facts'
import { withLineWork } from '../../engine/line'
import { isRun, matchUp } from '../../engine/matchup'
import type { Play } from '../../types/play'
import { usePlayback } from '../PlayViewer/usePlayback'
import styles from './GameDay.module.css'

const calm = window.matchMedia('(prefers-reduced-motion: reduce)')

// The call, big enough to show a player. It runs once when it comes up, and again with a tap.
// `now` puts it on the same part of the field as the ball above.
export function RunningPlay({ play, opponent, field, now }: { play: Play; opponent?: Play; field: GameField; now: Placed }) {
  const matchup = useMemo(() => opponent && matchUp(play, opponent), [play, opponent])
  const shown = useMemo(() => matchup?.play ?? withLineWork(play, isRun(play)), [matchup, play])
  const watched = useMemo(() => playersToWatch(play), [play])
  const { isPlaying, toggle, restart, registerMarker, ballMarker } = usePlayback(shown, matchup?.ball, !calm.matches)
  const ours = shown.players.filter(({ side }) => side === play.category)
  const view = useMemo(() => standardView([], play.fieldWidth), [play])

  function run() {
    restart()
    if (!isPlaying) toggle()
  }

  return (
    <button type="button" className={`night ${styles.running}`} data-sound="none" aria-label={`Run ${play.name}`} onClick={run}>
      <Field
        view={view}
        fieldWidth={play.fieldWidth}
        firstDown={now.distance}
        place={{ spot: now.spot, length: field.length, isOurs: play.category === 'offense' }}
        over={
          <>
            {shown.players.map((player) => (
              <PlayerMarker
                key={player.id}
                player={player}
                ref={(element) => {
                  registerMarker(player.id, element)
                  return () => registerMarker(player.id, null)
                }}
              />
            ))}
            {matchup?.ball && <BallMarker ref={ballMarker} start={matchup.ball.start} />}
          </>
        }
      >
        {ours.map((player) => (
          <PlayerPaths key={player.id} player={player} watch={watched.has(player.id)} />
        ))}
      </Field>
      {!isPlaying && (
        <span className={styles.again}>
          <RotateCcw size={16} aria-hidden /> Run it
        </span>
      )}
    </button>
  )
}
