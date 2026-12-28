import { useEffect, useEffectEvent, useMemo } from 'react'
import { BallMarker } from '../../components/BallMarker/BallMarker'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { playersToWatch } from '../../engine/facts'
import { withLineWork } from '../../engine/line'
import { isRun, type Matchup } from '../../engine/matchup'
import { useSpeed } from '../../store/speed'
import type { Play } from '../../types/play'
import { usePlayback } from '../PlayViewer/usePlayback'

// How long the end of the play stays up before it goes again.
const REST = 1100

// The play running on the field it's being drawn on, over and over. A change to the play
// shows up in the middle of it.
export function LiveRun({ play: drawn, matchup }: { play: Play; matchup?: Matchup }) {
  const play = useMemo(() => matchup?.play ?? withLineWork(drawn, isRun(drawn)), [drawn, matchup])
  const watched = useMemo(() => playersToWatch(drawn), [drawn])
  const speed = useSpeed((state) => state.speed)
  const { isPlaying, toggle, registerMarker, ballMarker } = usePlayback(play, matchup?.ball, true, { speed })
  const again = useEffectEvent(toggle)

  useEffect(() => {
    if (isPlaying) return
    const timer = setTimeout(() => again(), REST)
    return () => clearTimeout(timer)
  }, [isPlaying])

  return (
    <g data-running>
      {play.players.map((player) => (
        <PlayerMarker
          key={player.id}
          player={player}
          watch={watched.has(player.id)}
          ref={(element) => {
            registerMarker(player.id, element)
            return () => registerMarker(player.id, null)
          }}
        />
      ))}
      {matchup?.ball && <BallMarker ref={ballMarker} start={matchup.ball.start} />}
    </g>
  )
}
