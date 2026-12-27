import { Link } from 'react-router'
import { standardView, toSvg } from '../../engine/coords'
import type { Play, Position } from '../../types/play'
import { Field } from '../Field/Field'
import { Route } from '../Route/Route'
import styles from './PlayCard.module.css'

// Shorter paths, in yards, would only cover the player at this size.
const MIN_PATH = 2.5

function pathLength(path: Position[]) {
  return path
    .slice(1)
    .reduce((sum, { x, y }, i) => sum + Math.hypot(x - path[i].x, y - path[i].y), 0)
}

// A play drawn small. Labels would be unreadable, so players are plain shapes.
export function PlayCard({ play }: { play: Play }) {
  const taught = play.players.filter(
    (player) => (player.side === 'defense') === (play.category === 'defense'),
  )
  // The hot route is drawn last, so nothing crosses over it.
  const routes = taught
    .filter((player) => pathLength(player.path) >= MIN_PATH)
    .sort((a, b) => Number(a.id === play.hotReceiver) - Number(b.id === play.hotReceiver))
  return (
    <Link className={styles.card} to={`/plays/${play.id}`}>
      <div className={styles.diagram} aria-hidden="true">
        <Field simple view={standardView(taught.flatMap(({ start, path }) => [start, ...path]))}>
          {routes.map((player) => (
            <Route key={player.id} path={player.path} type={player.pathType} hot={player.id === play.hotReceiver} />
          ))}
          {taught.map((player) => {
            const { x, y } = toSvg(player.start)
            return player.side === 'offense' ? (
              <circle key={player.id} className={`${styles.offense} ${player.id === play.hotReceiver ? styles.hot : ''}`} cx={x} cy={y} r={0.65} />
            ) : (
              <path
                key={player.id}
                className={styles.defense}
                d={`M${x - 0.7} ${y - 0.7} l1.4 1.4 m0 -1.4 l-1.4 1.4`}
              />
            )
          })}
        </Field>
      </div>
      <span className={styles.name}>{play.name}</span>
    </Link>
  )
}
