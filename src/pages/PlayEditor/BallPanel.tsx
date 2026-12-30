import { Split, X } from 'lucide-react'
import ui from '../../components/ui/ui.module.css'
import { exchangesOf } from '../../engine/handling'
import { canHandle, decideOf, holderOf, quarterbackOf, setDecide, setSteps, stepsOf, withKeeper } from '../../engine/moves'
import { canGetPass, quickest, targetOf } from '../../engine/reads'
import type { DraftPlayer } from '../../types/draft'
import { MOST_MOVES, type How, type Play } from '../../types/play'
import { Badge } from './Badge'
import { PassOrder } from './PassOrder'
import styles from './Panel.module.css'

const HOWS: { how: How; name: string }[] = [
  { how: 'hand', name: 'Hand' },
  { how: 'pitch', name: 'Pitch' },
  { how: 'fake', name: 'Fake' },
]

type BallPanelProps = {
  players: DraftPlayer[]
  play: Play
  teamSize: number
  fieldWidth: number
  onPlayers: (players: DraftPlayer[]) => void
  onSelect: (player: DraftPlayer) => void
}

// Where the ball goes, from the snap to the end: who handles it, whether the quarterback gets to
// decide, and who runs or catches it.
export function BallPanel({ players, play, teamSize, fieldWidth, onPlayers, onSelect }: BallPanelProps) {
  const quarterback = quarterbackOf(players)
  const rest = <PassOrder players={players} play={play} teamSize={teamSize} onPlayers={onPlayers} onSelect={onSelect} />
  if (!quarterback) return rest

  const steps = stepsOf(players)
  const list = steps.map(({ player, how }) => ({ id: player.id, how }))
  const holder = holderOf(players)
  const decide = decideOf(players)
  const target = targetOf(players, teamSize)
  const others = players.filter((player) => canHandle(player) && player.id !== holder?.id).sort((a, b) => a.start.x - b.start.x)
  // The runner needs somewhere to go, or they never meet.
  const lost = steps.find(({ player, how }) => player.group !== 'QB' && how !== 'fake' && (player.points.length === 0 || player.pathType === 'block'))?.player
  const offense = play.players.filter(({ side }) => side === 'offense')
  const isFar = !lost && exchangesOf(play, offense).some((one, i) => one.how === 'pitch' && steps[i]?.how === 'hand')
  // He can only pull it back from a plain handoff to someone who runs with it.
  const canDecide = steps.length === 1 && steps[0].how === 'hand' && holder?.carries
  const catchers = players.filter((player) => canGetPass(player, teamSize)).sort((a, b) => a.start.x - b.start.x)

  return (
    <>
      <div className={styles.picker} role="group" aria-label="Who handles the ball">
        <h2 className={styles.heading}>
          Who handles the ball <span>In order</span>
        </h2>
        <ol className={`${styles.cards} ${styles.order}`}>
          <li className={styles.versus}>
            <Badge player={quarterback} />
            <span className={styles.snap}>Gets the snap</span>
          </li>
          {steps.map(({ player, how }, i) => (
            // The same player can get it twice.
            <li key={`${i} ${player.id}`} className={styles.versus}>
              <Badge player={player} />
              <div className={styles.segments} role="group" aria-label={`How ${player.label} gets it`}>
                {HOWS.map(({ how: option, name }) => (
                  <button key={option} type="button" aria-pressed={how === option} onClick={() => onPlayers(setSteps(players, list.map((step, k) => (k === i ? { ...step, how: option } : step))))}>
                    {name}
                  </button>
                ))}
              </div>
              <button type="button" className={styles.free} aria-label={`Take out step ${i + 1}, ${player.label}`} onClick={() => onPlayers(setSteps(players, list.filter((_, k) => k !== i)))}>
                <X size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ol>
        {steps.length < MOST_MOVES && others.length > 0 && (
          <div className={styles.give}>
            <span>{holder?.label} gives it to</span>
            <div className={`${styles.segments} ${styles.throws}`} role="group" aria-label={`${holder?.label} gives it to`}>
              {others.map(({ id, label }) => (
                <button key={id} type="button" aria-label={`Give it to ${label}`} onClick={() => onPlayers(setSteps(players, [...list, { id, how: 'hand' }]))}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {lost && (
          <button type="button" className={`${ui.button} ${ui.primary} ${styles.next}`} onClick={() => onSelect(lost)}>
            Give {lost.label} a path to run
          </button>
        )}
        {isFar && <p className={`${styles.about} ${styles.far}`}>They’re too far apart to hand it off, so it gets tossed. Bring their paths closer for a handoff.</p>}
      </div>

      {canDecide && (
        <div className={styles.picker}>
          <h2 className={styles.heading}>
            {quarterback.label} can change it <span>After the snap</span>
          </h2>
          <div className={`${styles.kinds} ${styles.choices}`} role="group" aria-label="The quarterback’s choice">
            <button type="button" className={styles.tile} aria-pressed={!decide} onClick={() => onPlayers(setDecide(players, undefined))}>
              <strong>No, hand it off</strong>
              {holder.label} gets it every time
            </button>
            <button type="button" className={styles.tile} aria-pressed={decide?.then === 'keep'} onClick={() => onPlayers(setDecide(withKeeper(players, fieldWidth), { key: 'end', then: 'keep' }))}>
              <strong>Read option</strong>
              Watch the end, maybe keep it
            </button>
            <button
              type="button"
              className={styles.tile}
              aria-pressed={decide?.then === 'throw'}
              disabled={catchers.length === 0}
              onClick={() => onPlayers(setDecide(players, { key: 'backer', then: 'throw' }, (target ?? quickest(players, teamSize) ?? catchers[0]).id))}
            >
              <strong>RPO</strong>
              {catchers.length === 0 ? 'Give someone a route first' : 'Watch a linebacker, maybe throw it'}
            </button>
          </div>
          {decide?.then === 'throw' && (
            <div className={styles.give}>
              <span>If the linebacker comes up, throw to</span>
              <div className={`${styles.segments} ${styles.throws}`} role="group" aria-label="Throw it to">
                {catchers.map(({ id, label }) => (
                  <button key={id} type="button" aria-label={`Throw it to ${label}`} aria-pressed={id === target?.id} onClick={() => onPlayers(setDecide(players, decide, id))}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {decide && (
            <p className={`${styles.about} ${styles.hotNote}`}>
              <Split size={17} aria-hidden />
              <span>
                {decide.then === 'keep'
                  ? `If the end goes after ${holder.label}, ${quarterback.label} keeps it and runs.`
                  : `If the linebacker goes after ${holder.label}, ${quarterback.label} throws it.`}{' '}
                If not, {holder.label} gets it. Bring in a defense in Test it to see which one happens.
              </span>
            </p>
          )}
        </div>
      )}
      {/* The choice above already says how it ends. */}
      {!decide && rest}
    </>
  )
}
