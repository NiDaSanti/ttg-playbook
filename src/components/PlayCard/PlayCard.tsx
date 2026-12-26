import { Link } from 'react-router'
import { standardView, toSvg } from '../../engine/coords'
import type { Play } from '../../types/play'
import { Field } from '../Field/Field'
import { Route } from '../Route/Route'
import styles from './PlayCard.module.css'

// A play drawn small. Labels would be unreadable, so players are plain shapes.
export function PlayCard({ play }: { play: Play }) {
  const taught = play.players.filter(
    (player) => (player.side === 'defense') === (play.category === 'defense'),
  )
  return (
    <Link className={styles.card} to={`/plays/${play.id}`}>
      <div className={styles.diagram} aria-hidden="true">
        <Field simple view={standardView(taught.flatMap(({ start, path }) => [start, ...path]))}>
          {taught.map((player) => (
            <Route key={player.id} path={player.path} type={player.pathType} hot={player.id === play.hotReceiver} />
          ))}
          {taught.map((player) => {
            const { x, y } = toSvg(player.start)
            return player.side === 'offense' ? (
              <circle key={player.id} className={`${styles.offense} ${player.id === play.hotReceiver ? styles.hot : ''}`} cx={x} cy={y} r={0.8} />
            ) : (
              <path
                key={player.id}
                className={styles.defense}
                d={`M${x - 0.8} ${y - 0.8} l1.6 1.6 m0 -1.6 l-1.6 1.6`}
              />
            )
          })}
        </Field>
      </div>
      <span className={styles.name}>{play.name}</span>
    </Link>
  )
}
