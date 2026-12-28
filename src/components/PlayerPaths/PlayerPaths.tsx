import { toSvg } from '../../engine/coords'
import { motionPath } from '../../engine/motion'
import type { Player, Position } from '../../types/play'
import { Route } from '../Route/Route'
import styles from './PlayerPaths.module.css'

type PlayerPathsProps = {
  player: Pick<Player, 'side' | 'start' | 'pathType'> & {
    path: Position[]
    motion?: Position
    option?: { path: Position[]; pathType?: Player['pathType'] }
  }
  watch?: boolean
  quiet?: boolean
  // Which assignment is being run. Left out, both are shown.
  runs?: 'main' | 'option'
}

// Everything drawn for one player: his motion, his path, and his option.
export function PlayerPaths({ player, watch, quiet, runs }: PlayerPathsProps) {
  const { side, start, motion, path, pathType, option } = player
  const from = motion && side === 'offense' ? toSvg(motion) : undefined
  return (
    <>
      {motion && from && (
        <>
          <Route path={motionPath(motion, start)} type="motion" quiet={quiet} />
          {/* Where he lines up first. */}
          <circle className={`${styles.from} ${quiet ? styles.quiet : ''}`} cx={from.x} cy={from.y} r={1} />
        </>
      )}
      {option && <Route path={option.path} type={option.pathType} isOption quiet={quiet || runs === 'main'} />}
      <Route path={path} type={pathType} watch={watch} quiet={quiet || (option && runs === 'option')} />
    </>
  )
}
