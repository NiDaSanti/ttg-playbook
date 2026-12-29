import { lazy, Suspense, useEffect, useEffectEvent, useMemo } from 'react'
import { BallMarker } from '../../components/BallMarker/BallMarker'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { playersToWatch } from '../../engine/facts'
import { withLineWork } from '../../engine/line'
import { isRun, type Matchup } from '../../engine/matchup'
import { zonesOf } from '../../engine/zones'
import { useSpeed } from '../../store/speed'
import type { League } from '../../types/league'
import type { Play } from '../../types/play'
import { usePlayback } from '../PlayViewer/usePlayback'
import styles from './PlayEditor.module.css'

// 3D is a big download, so it waits until someone wants it.
const Stage = lazy(() => import('../../components/Stage/Stage'))

// How long the end of the play stays up before it goes again. In 3D there's a tackle to see.
const REST = 1100
const REST_3D = 2100

type RunProps = { play: Play; matchup?: Matchup }

// The play over and over. A change to it shows up in the middle of it.
function useLoop({ play: drawn, matchup }: RunProps, rest: number) {
  const play = useMemo(() => matchup?.play ?? withLineWork(drawn, isRun(drawn)), [drawn, matchup])
  const watched = useMemo(() => playersToWatch(drawn), [drawn])
  const speed = useSpeed((state) => state.speed)
  const { isPlaying, toggle, time, registerMarker, ballMarker } = usePlayback(play, matchup?.ball, true, { speed, pass: matchup?.pass, hasCrowd: false })
  const again = useEffectEvent(toggle)

  useEffect(() => {
    if (isPlaying) return
    const timer = setTimeout(() => again(), rest)
    return () => clearTimeout(timer)
  }, [isPlaying, rest])

  return { play, watched, time, registerMarker, ballMarker }
}

// Running on the field it's being drawn on.
export function LiveRun(props: RunProps) {
  const { matchup } = props
  const { play, watched, registerMarker, ballMarker } = useLoop(props, REST)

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

// The same, in 3D over the field.
export function LiveRun3D({ subject, league, ...props }: RunProps & { subject?: string; league?: League }) {
  const { play: drawn, matchup } = props
  const { play, watched, time } = useLoop(props, REST_3D)
  // Only the team being drawn has its paths on the grass, so they can be told apart.
  const routes = useMemo(
    () => drawn.players.filter(({ side }) => (side === 'defense') === (drawn.category === 'defense')),
    [drawn],
  )
  const zones = useMemo(() => zonesOf(play), [play])
  return (
    <div className={styles.stage} data-running-3d>
      <Suspense fallback={<p className={styles.loading}>Opening the stadium…</p>}>
        <Stage
          play={play}
          ball={matchup?.ball}
          pass={matchup?.pass}
          time={time}
          subject={subject}
          routes={routes}
          zones={zones}
          watched={watched}
          league={league}
          compact
        />
      </Suspense>
    </div>
  )
}
