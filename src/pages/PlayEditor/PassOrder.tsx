import { ArrowUp, Flame, Plus, X } from 'lucide-react'
import ui from '../../components/ui/ui.module.css'
import { shortJob } from '../../engine/assignments'
import { isQuick, ORDINALS, passOrder, pickHot, quickest, setOrder } from '../../engine/reads'
import type { DraftPlayer } from '../../types/draft'
import type { Play } from '../../types/play'
import { Badge } from './Badge'
import styles from './Panel.module.css'

type PassOrderProps = {
  players: DraftPlayer[]
  play: Play
  teamSize: number
  onPlayers: (players: DraftPlayer[]) => void
  onSelect: (player: DraftPlayer) => void
}

// Who gets the pass first, second and so on, and who gets it if the rush is fast.
export function PassOrder({ players, play, teamSize, onPlayers, onSelect }: PassOrderProps) {
  const { reads, rest } = passOrder(players, teamSize)
  const everyone = [...reads, ...rest]
  if (everyone.length === 0) return <p className={styles.about}>Give someone a route first. Then pick who the quarterback looks at first, second and so on.</p>

  const ids = reads.map(({ id }) => id)
  const hot = everyone.find((player) => player.hot)
  const quick = hot ? undefined : quickest(players, teamSize)
  const moveUp = (i: number) => onPlayers(setOrder(players, [...ids.slice(0, i - 1), ids[i], ids[i - 1], ...ids.slice(i + 1)]))

  return (
    <div role="group" aria-label="Who gets the pass">
      <h2 className={styles.heading}>
        Who gets the pass <span>First to last</span>
      </h2>
      <ol className={`${styles.cards} ${styles.order}`}>
        {everyone.map((player, i) => {
          const { id, label } = player
          const drawn = play.players.find((other) => other.id === id)
          const isRead = i < reads.length
          return (
            <li key={id} className={styles.versus} data-off={!isRead || undefined}>
              <b className={styles.place}>{isRead ? ORDINALS[player.read! - 1] : '–'}</b>
              <button type="button" className={styles.catcher} aria-label={`Open ${label}`} onClick={() => onSelect(player)}>
                <Badge player={player} />
                {drawn && shortJob(drawn, play)}
              </button>
              {isRead && i > 0 && (
                <button type="button" className={styles.free} aria-label={`Move ${label} up`} onClick={() => moveUp(i)}>
                  <ArrowUp size={19} aria-hidden />
                </button>
              )}
              {isRead ? (
                <button type="button" className={styles.free} aria-label={`Take ${label} out of the order`} onClick={() => onPlayers(setOrder(players, ids.filter((other) => other !== id)))}>
                  <X size={18} aria-hidden />
                </button>
              ) : (
                reads.length < ORDINALS.length && (
                  <button type="button" className={styles.free} aria-label={`Make ${label} ${ORDINALS[reads.length]}`} onClick={() => onPlayers(setOrder(players, [...ids, id]))}>
                    <Plus size={19} aria-hidden />
                  </button>
                )
              )}
              <button type="button" className={`${styles.free} ${styles.flame}`} aria-label={`Hot route to ${label}`} aria-pressed={player.hot} onClick={() => onPlayers(pickHot(players, id))}>
                <Flame size={20} aria-hidden />
              </button>
            </li>
          )
        })}
      </ol>
      <p className={`${styles.about} ${styles.hotNote}`}>
        <Flame size={17} aria-hidden />
        <span>
          {hot
            ? `Hot route: if the rush comes fast, the ball goes to ${hot.label} right away.${isQuick(hot) ? '' : ` That route takes a while to open. A shorter one works better.`}`
            : 'Tap a flame to pick the hot route. That’s where the ball goes if the rush comes fast.'}
        </span>
      </p>
      {quick && (
        <button type="button" className={ui.button} onClick={() => onPlayers(pickHot(players, quick.id))}>
          Use {quick.label}, the quickest route
        </button>
      )}
    </div>
  )
}
