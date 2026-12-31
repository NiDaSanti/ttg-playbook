import { memo } from 'react'
import { standardView, toSvg } from '../../engine/coords'
import { taughtSide } from '../../engine/draft'
import { playersToWatch } from '../../engine/facts'
import { pathLength } from '../../engine/motion'
import type { Play } from '../../types/play'
import { Field } from '../Field/Field'
import { KickPath } from '../KickPath/KickPath'
import { PlayerPaths } from '../PlayerPaths/PlayerPaths'
import styles from './PlayDiagram.module.css'

// Shorter paths, in yards, would only cover the player at this size.
const MIN_PATH = 2.5

// A play drawn small. Labels would be unreadable, so players are plain O's and X's.
// Only drawn again if the play changes, since a page can have dozens.
export const PlayDiagram = memo(function PlayDiagram({ play }: { play: Play }) {
  const watched = playersToWatch(play)
  // Players to watch are drawn last, so nothing crosses over them.
  const taught = play.players
    .filter((player) => player.side === taughtSide(play))
    .sort((a, b) => Number(watched.has(a.id)) - Number(watched.has(b.id)))
  const kicker = play.players.find(({ id }) => id === play.kick?.by)
  return (
    <div className={styles.diagram} aria-hidden="true">
      <Field
        simple
        fieldWidth={play.fieldWidth}
        view={standardView(
          [...taught.flatMap(({ start, path, option }) => [start, ...path, ...(option?.path ?? [])]), ...(play.kick?.side === 'offense' ? [play.kick.to] : [])],
          play.fieldWidth,
        )}
      >
        {taught
          .filter((player) => pathLength(player.path) >= MIN_PATH || player.motion || player.option)
          .map((player) => (
            <PlayerPaths key={player.id} player={player} watch={watched.has(player.id)} />
          ))}
        {play.kick?.side === 'offense' && kicker && <KickPath from={kicker.start} kick={play.kick} />}
        {taught.map((player) => {
          const { x, y } = toSvg(player.start)
          const watch = watched.has(player.id) ? styles.watch : ''
          return player.side === 'offense' ? (
            <circle
              key={player.id}
              className={`${styles.offense} ${watch}`}
              cx={x}
              cy={y}
              r={0.7}
            />
          ) : (
            <path
              key={player.id}
              className={`${styles.defense} ${watch}`}
              d={`M${x - 0.7} ${y - 0.7} l1.4 1.4 m0 -1.4 l-1.4 1.4`}
            />
          )
        })}
      </Field>
    </div>
  )
})
