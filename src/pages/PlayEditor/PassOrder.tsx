import { ArrowUp, Flame, Plus, Target, X } from 'lucide-react'
import ui from '../../components/ui/ui.module.css'
import { shortJob } from '../../engine/assignments'
import { isQuick, ORDINALS, passOrder, pickHot, pickTarget, quickest, setOrder, targetOf } from '../../engine/reads'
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

// Who the pass is for. It's either one player every time, or whoever comes open: first, second and
// so on, and someone for when the rush is fast.
export function PassOrder({ players, play, teamSize, onPlayers, onSelect }: PassOrderProps) {
  const { reads, rest } = passOrder(players, teamSize)
  const everyone = [...reads, ...rest]
  if (everyone.length === 0) return <p className={styles.about}>Give someone a route first. Then pick who the pass goes to.</p>

  const target = targetOf(players, teamSize)
  const hasQuarterback = players.some(({ group, side }) => group === 'QB' && side === 'offense')
  const picker = (
    <div className={styles.picker}>
      <h2 className={styles.heading}>
        Throw it to <span>Pick one</span>
      </h2>
      <div className={`${styles.segments} ${styles.throws}`} role="group" aria-label="Throw it to">
        {[...everyone].sort((a, b) => a.start.x - b.start.x).map(({ id, label }) => (
          <button key={id} type="button" aria-label={`Throw it to ${label}`} aria-pressed={id === target?.id} onClick={() => onPlayers(pickTarget(players, id))}>
            {label}
          </button>
        ))}
        <button type="button" className={styles.whoever} aria-pressed={!target} onClick={() => onPlayers(pickTarget(players))}>
          Whoever’s open
        </button>
      </div>
      {!hasQuarterback && <p className={styles.about}>There’s no quarterback yet, so nobody can throw it.</p>}
    </div>
  )
  if (target) {
    return (
      <>
        {picker}
        <p className={`${styles.about} ${styles.hotNote}`}>
          <Target size={17} aria-hidden />
          <span>
            The pass goes to {target.label} every time. If a defender is right there, it gets knocked down. Pick “Whoever’s open” to set a 1st, 2nd and 3rd look instead.
          </span>
        </p>
      </>
    )
  }

  const ids = reads.map(({ id }) => id)
  const hot = everyone.find((player) => player.hot)
  const quick = hot ? undefined : quickest(players, teamSize)
  const moveUp = (i: number) => onPlayers(setOrder(players, [...ids.slice(0, i - 1), ids[i], ids[i - 1], ...ids.slice(i + 1)]))

  return (
    <div role="group" aria-label="Who gets the pass">
      {picker}
      <h2 className={styles.heading}>
        Who gets looked at <span>First to last</span>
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
