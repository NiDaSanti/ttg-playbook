import { ArrowRight, Check, Flame, FlipHorizontal2, Lasso, Pencil, Swords, Target, Trash2, Undo2, X } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import ui from '../../components/ui/ui.module.css'
import { toSvg } from '../../engine/coords'
import { resize } from '../../engine/areas'
import { inOrder, needsJob } from '../../engine/assignments'
import { curvedPath, setRound, straighten } from '../../engine/curve'
import { asOption, fromOption, giveJob, isBlocking, mirrorMate, mirrorTo, setMotion, setRead, takesOf, type MotionKind } from '../../engine/draft'
import { LANDMARKS, hasLandmark, sendTo } from '../../engine/landmarks'
import { routeFor, toRoute } from '../../engine/library'
import { link } from '../../engine/matchmaking'
import { holderOf, isInvolved } from '../../engine/moves'
import { jobOf, positionName } from '../../engine/jobs'
import { ORDINALS, canGetPass, pickTarget, targetOf } from '../../engine/reads'
import { isAssigned, treesFor, type Assignment } from '../../engine/routes'
import { zonesOf } from '../../engine/zones'
import type { Draft, DraftPlayer } from '../../types/draft'
import { canBeHot, type DrawnPoint, type OptionWhen, type Play, type Position } from '../../types/play'
import { useLibrary } from '../../store/library'
import { newId } from '../../utils/newId'
import { Badge } from './Badge'
import styles from './Panel.module.css'
import { SaveAs } from './SaveAs'

export type Tab = 'assignment' | 'motion' | 'option'

const MOTIONS: { kind: MotionKind | null; name: string; about: string }[] = [
  { kind: null, name: 'None', about: 'Set before the snap' },
  { kind: 'across', name: 'Across', about: 'To the other side' },
  { kind: 'jet', name: 'Jet', about: 'Fast, past the QB' },
  { kind: 'short', name: 'Short', about: 'A few yards in' },
]

const WHENS: { when: OptionWhen; name: string; about: string }[] = [
  { when: 'man', name: 'Man', about: 'Defenders follow receivers' },
  { when: 'zone', name: 'Zone', about: 'Defenders cover areas' },
  { when: 'blitz', name: 'Blitz', about: 'Five or more rush' },
  { when: 'press', name: 'Press', about: 'A defender is up close' },
  { when: 'off', name: 'Off', about: 'The defender plays back' },
  { when: 'other', name: 'My own', about: 'Write your own read' },
]
// Seconds to hold before running, for delays and screens.
const WAITS = [0, 0.5, 1, 1.5]

type PlayerPanelProps = {
  player: DraftPlayer
  draft: Draft
  play: Play
  tab: Tab
  onTab: (tab: Tab) => void
  drawing: boolean
  onDraw: () => void
  // Tracing the edge of the zone.
  outlining: boolean
  onOutline: () => void
  // `sameStep` keeps typing a word to one undo.
  onChange: (player: DraftPlayer, sameStep?: boolean) => void
  onChangeAll: (players: DraftPlayer[]) => void
  onHot: () => void
  onCarries: () => void
  // Opens the Match up step, to bring in the other team.
  onMatch: () => void
  onDelete: () => void
  onDone: () => void
  // Goes on to another player.
  onNext: (player: DraftPlayer) => void
}

// Everything one player does: his assignment, motion before the snap, and an option.
export function PlayerPanel({
  player, draft, play, tab, onTab, drawing, onDraw, outlining, onOutline, onChange, onChangeAll, onHot, onCarries, onMatch, onDelete, onDone, onNext,
}: PlayerPanelProps) {
  const { players, fieldWidth, teamSize } = draft
  const { side, group, motion, option } = player
  const isOffense = side === 'offense'
  const drawn = play.players.find(({ id }) => id === player.id)
  const teammates = play.players.filter((other) => other.side === side)
  const isSkill = isOffense && group !== 'OL'
  // Whoever the pass is meant for, if the coach has picked someone.
  const target = targetOf(players, teamSize)
  const tabs: { value: Tab; name: string; isOn: boolean }[] = [
    { value: 'assignment', name: isSkill && group !== 'QB' ? 'Primary' : 'Assignment', isOn: false },
    ...(isSkill ? [{ value: 'option' as const, name: 'Secondary', isOn: option !== undefined }] : []),
    // Linemen have to stay set, and the quarterback takes the snap.
    ...(isSkill && group !== 'QB' ? [{ value: 'motion' as const, name: 'Motion', isOn: motion !== undefined }] : []),
  ]
  const library = useLibrary()
  const hasTyped = useRef(false)
  const startTyping = () => (hasTyped.current = false)
  function type(changes: Partial<DraftPlayer>) {
    onChange({ ...player, ...changes }, hasTyped.current)
    hasTyped.current = true
  }
  // Who he could cover or block, left to right.
  const canMatch = isOffense ? isBlocking(player) : player.job === 'man'
  const opponents = players
    .filter((other) => other.side !== side && (isOffense || (canBeHot(other.group, teamSize) && link(players, player.id, other.id, draft))))
    .sort((a, b) => a.start.x - b.start.x)

  function renderMatch() {
    if (!canMatch) return null
    const taken = takesOf(player)
    return (
      <div>
        <h3 className={styles.heading}>
          {isOffense ? 'Who to block' : 'Who to cover'} <span>{taken && !taken.id ? `Looking for ${taken.label}` : 'One on one'}</span>
        </h3>
        {opponents.length > 0 ? (
          <div className={styles.chips} role="group" aria-label={isOffense ? 'Who to block' : 'Who to cover'}>
            {opponents.map((other) => (
              <button
                key={other.id}
                type="button"
                className={styles.chip}
                aria-label={`${isOffense ? 'Block' : 'Cover'} ${other.label}`}
                aria-pressed={taken?.id === other.id}
                onClick={() => {
                  const next = link(players, player.id, other.id, draft)
                  if (next) onChangeAll(next.players)
                }}
              >
                <Badge player={other} />
              </button>
            ))}
          </div>
        ) : (
          <button type="button" className={ui.button} onClick={onMatch}>
            <Swords size={17} aria-hidden /> Bring in {isOffense ? 'a defense' : 'an offense'}
          </button>
        )}
      </div>
    )
  }

  const zone = drawn && zonesOf(play).find(({ playerId }) => playerId === player.id)

  // Where the zone is: one with a name, or any shape drawn by hand.
  function renderZone() {
    const isDrawn = player.area !== undefined
    const size = (wide: number, tall: number) => zone && onChange(resize(player, zone, wide, tall, fieldWidth))
    return (
      <>
        <div>
          <h3 className={styles.heading}>
            Zone <span>{zone?.name}</span>
          </h3>
          <div className={styles.row}>
            <button type="button" className={`${ui.button} ${styles.toggle}`} aria-pressed={outlining} onClick={onOutline}>
              <Lasso size={17} aria-hidden /> {isDrawn ? 'Draw it again' : 'Draw my own'}
            </button>
            {isDrawn && (
              <button type="button" className={ui.button} onClick={() => onChange({ ...player, area: undefined, zoneName: undefined })}>
                Back to an oval
              </button>
            )}
          </div>
        </div>
        <div role="group" aria-label="Zone size">
          <h3 className={styles.heading}>Size</h3>
          <div className={styles.sizes}>
            <button type="button" className={ui.button} onClick={() => size(1.15, 1.15)}>Bigger</button>
            <button type="button" className={ui.button} onClick={() => size(1 / 1.15, 1 / 1.15)}>Smaller</button>
            <button type="button" className={ui.button} onClick={() => size(1.15, 1)}>Wider</button>
            <button type="button" className={ui.button} onClick={() => size(1, 1.15)}>Taller</button>
          </div>
        </div>
        {(['Underneath', 'Deep'] as const).map((row) => (
          <div key={row} role="group" aria-label={row}>
            <h3 className={styles.heading}>{row}</h3>
            <div className={styles.places}>
              {LANDMARKS.filter((landmark) => landmark.row === row).map((landmark) => (
                <button key={landmark.id} type="button" className={styles.placeTile} aria-pressed={hasLandmark(player, landmark, fieldWidth)} onClick={() => onChange(sendTo(player, landmark, fieldWidth))}>
                  {landmark.title}
                </button>
              ))}
            </div>
          </div>
        ))}
        <label className={styles.field}>
          Zone name
          <input className={styles.input} maxLength={16} placeholder={zone?.name} value={player.zoneName ?? ''} onFocus={startTyping} onChange={(event) => type({ zoneName: event.target.value || undefined })} />
        </label>
      </>
    )
  }

  const others = players.filter((other) => other.motion && other.id !== player.id)

  // A run gives him the ball, and takes it from whoever had it.
  function assign({ points: preset, pathType }: Assignment, isRun: boolean) {
    // Rounded cuts stay rounded on the next route picked.
    const points = isRound(tab === 'option' ? asOption(player) : player) ? setRound(preset, true) : preset
    if (tab === 'option') return onChange(fromOption(player, { ...player, points, pathType }))
    const handles = isInvolved(players, player.id)
    onChangeAll(
      players.map((other) =>
        // Already part of how the ball gets around, a new path doesn't change that.
        other.id === player.id ? { ...player, points, pathType, carries: isRun && !handles ? true : handles ? player.carries : false }
        : isRun && !handles ? { ...other, carries: false, gets: undefined, decide: undefined }
        : other,
      ),
    )
  }

  // The option starts out sharing the first part of his route.
  function setWhen(when: OptionWhen) {
    const points = player.pathType === 'route' ? player.points.slice(0, -1) : []
    onChange({ ...player, option: option ? { ...option, when } : { when, read: '', points, pathType: 'route' } })
  }

  function setPoints(target: DraftPlayer, points: DrawnPoint[]) {
    onChange(tab === 'option' ? fromOption(player, { ...target, points }) : { ...player, points })
  }

  // One-tap assignments, and drawing by hand. The same for his first assignment and his option.
  function renderPicker(target: DraftPlayer) {
    return (
      <>
        {renderDraw(target)}
        {/* These don't move when one is picked, so the next is always in the same place. */}
        {treesFor(target, fieldWidth).map(({ title, presets }) => (
          <div key={title} role="group" aria-label={title}>
            <h3 className={styles.heading}>{title}</h3>
            <div className={styles.tiles}>
              {presets.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  className={styles.tile}
                  aria-pressed={isAssigned(target, preset)}
                  onClick={() => assign(preset, title === 'Run')}
                >
                  <RoutePicture start={target.start} preset={isRound(target) ? { ...preset, points: setRound(preset.points, true) } : preset} />
                  {preset.name}
                </button>
              ))}
            </div>
          </div>
        ))}
        {renderCurves(target)}
        {renderMine(target)}
      </>
    )
  }

  function renderDraw(target: DraftPlayer) {
    return (
      <div className={styles.row}>
        <button type="button" className={`${ui.button} ${styles.toggle}`} aria-pressed={drawing} aria-label="Draw path" onClick={onDraw}>
          <Pencil size={17} aria-hidden /> Draw
        </button>
        <button
          type="button"
          className={ui.button}
          disabled={target.points.length === 0}
          onClick={() => setPoints(target, target.points.slice(0, -1))}
        >
          <Undo2 size={17} aria-hidden /> Last point
        </button>
        <button type="button" className={ui.button} disabled={target.points.length === 0} onClick={() => setPoints(target, [])}>
          Clear
        </button>
      </div>
    )
  }

  // Routes the coach saved, turned around for players on the right.
  function renderMine(target: DraftPlayer) {
    const canSave = target.points.length > 0 && target.pathType === 'route'
    if (group === 'QB' || (library.routes.length === 0 && !canSave)) return null
    return (
      <div role="group" aria-label="My routes">
        <h3 className={styles.heading}>My routes</h3>
        {library.routes.length > 0 && (
          <div className={`${styles.tiles} ${styles.mine}`}>
            {library.routes.map((route) => {
              const preset: Assignment = { name: route.name, pathType: 'route', points: routeFor(route, target.start, fieldWidth) }
              return (
                <div key={route.id}>
                  <button type="button" className={styles.tile} aria-pressed={isAssigned(target, preset)} onClick={() => assign(preset, false)}>
                    <RoutePicture start={target.start} preset={preset} />
                    {route.name}
                  </button>
                  <button
                    type="button"
                    className={styles.remove}
                    aria-label={`Delete ${route.name}`}
                    onClick={() => window.confirm(`Delete the "${route.name}" route?`) && library.removeRoute(route.id)}
                  >
                    <X size={16} aria-hidden />
                  </button>
                </div>
              )
            })}
          </div>
        )}
        {canSave && (
          <SaveAs label="Save this route" suggestion={`My route ${library.routes.length + 1}`} onSave={(name) => library.saveRoute(toRoute(target, fieldWidth, newId('route'), name))} />
        )}
      </div>
    )
  }

  // How the route bends, once there's one to bend.
  function renderCurves(target: DraftPlayer) {
    const { points } = target
    const hasBends = points.some(({ bend }) => bend)
    if (points.length < 2 && !hasBends) return null
    return (
      <div className={styles.curves}>
        {points.length > 1 && (
          <Setting name="Cuts">
            {[false, true].map((round) => (
              <button key={String(round)} type="button" aria-pressed={isRound(target) === round} onClick={() => setPoints(target, setRound(points, round))}>
                {round ? 'Rounded' : 'Sharp'}
              </button>
            ))}
          </Setting>
        )}
        {hasBends && (
          <button type="button" className={ui.button} onClick={() => setPoints(target, straighten(points))}>
            Straighten
          </button>
        )}
      </div>
    )
  }

  const mate = player.points.length > 0 ? mirrorMate(players, player, fieldWidth) : undefined
  // Whoever still needs a job comes first, then everyone in turn.
  const team = inOrder(players.filter((other) => other.side === side))
  const place = team.findIndex(({ id }) => id === player.id)
  const after = [...team.slice(place + 1), ...team.slice(0, place)]
  const next = after.find(needsJob) ?? after[0]

  return (
    <section className={styles.panel} aria-label="Player">
      <header className={styles.player}>
        <input
          className={`${styles.badge} ${styles.label} ${isOffense ? '' : styles.defender}`}
          aria-label="Player label"
          maxLength={2}
          value={player.label}
          onFocus={startTyping}
          onChange={(event) => type({ label: event.target.value })}
        />
        <p className={styles.job}>
          <strong>{drawn && positionName(drawn, teammates)}</strong>
          {drawn && jobOf(drawn, play)}
        </p>
        <button type="button" className={ui.button} onClick={onDone}>
          <Check size={18} aria-hidden /> Done
        </button>
      </header>

      {tabs.length > 1 && (
        <div className={styles.tabs} role="group" aria-label="What to set">
          {tabs.map(({ value, name, isOn }) => (
            <button key={value} type="button" aria-pressed={tab === value} onClick={() => onTab(value)}>
              {name} {isOn && <i role="img" aria-label="Set" />}
            </button>
          ))}
        </div>
      )}

      <div className={styles.body}>
        {tab === 'assignment' && (
          <>
            {!isOffense && (
              <>
                <Setting name="Job">
                  {(['rush', 'man', 'zone'] as const).map((job) => (
                    <button key={job} type="button" className={styles.side} aria-pressed={player.job === job} onClick={() => onChange(giveJob(player, job, fieldWidth))}>
                      {job}
                    </button>
                  ))}
                </Setting>
                {renderMatch()}
                {player.job === 'zone' && renderZone()}
                {renderDraw(player)}
                {renderCurves(player)}
              </>
            )}
            {isOffense && renderMatch()}
            {isOffense && renderPicker(player)}
            {isOffense && canGetPass(player, teamSize) && !players.some(({ carries }) => carries) && holderOf(players)?.id !== player.id && (
              <div>
                <button
                  type="button"
                  className={`${ui.button} ${styles.toggle} ${styles.throwTo}`}
                  aria-pressed={target?.id === player.id}
                  onClick={() => onChangeAll(pickTarget(players, target?.id === player.id ? undefined : player.id))}
                >
                  <Target size={18} aria-hidden /> {target?.id === player.id ? `The pass goes to ${player.label}` : `Throw it to ${player.label}`}
                </button>
                {target && (
                  <p className={styles.about}>
                    {target.id === player.id ? 'Every time, open or not. Tap again to let the quarterback decide.' : `Right now it goes to ${target.label}.`}
                  </p>
                )}
              </div>
            )}
            {isOffense && !target && canGetPass(player, teamSize) && (
              <div>
                <h3 className={styles.heading}>
                  Quarterback’s read <span>Who gets looked at first</span>
                </h3>
                <div className={styles.segments} role="group" aria-label="Quarterback’s read">
                  {ORDINALS.map((name, i) => (
                    <button key={name} type="button" aria-pressed={player.read === i + 1} onClick={() => onChangeAll(setRead(players, player.id, i + 1))}>
                      {name}
                    </button>
                  ))}
                  <button type="button" aria-pressed={!player.read} onClick={() => onChangeAll(setRead(players, player.id))}>
                    None
                  </button>
                </div>
              </div>
            )}
            {mate && (
              <button type="button" className={ui.button} onClick={() => onChangeAll(players.map((other) => (other.id === mate.id ? mirrorTo(player, mate, fieldWidth) : other)))}>
                <FlipHorizontal2 size={17} aria-hidden /> Mirror this route to {mate.label}
              </button>
            )}
            {(canBeHot(group, teamSize) || isSkill) && isOffense && (
              <div className={styles.row}>
                {isSkill && (
                  <button type="button" className={`${ui.button} ${styles.toggle}`} aria-pressed={player.carries === true} onClick={onCarries}>
                    Carries the ball
                  </button>
                )}
                {canBeHot(group, teamSize) && !target && (
                  <button type="button" className={`${ui.button} ${styles.toggle}`} aria-pressed={player.hot} onClick={onHot}>
                    <Flame size={17} aria-hidden /> Hot route
                  </button>
                )}
                {player.hot && !target && <p className={styles.about}>If the rush comes fast, the ball goes to {player.label} right away.</p>}
              </div>
            )}
            <Setting name="Speed">
              {(['slow', 'normal', 'fast'] as const).map((speed) => (
                <button key={speed} type="button" className={styles.side} aria-pressed={player.speed === speed} onClick={() => onChange({ ...player, speed })}>
                  {speed}
                </button>
              ))}
            </Setting>
            {isOffense && group !== 'QB' && player.points.length > 0 && (
              <Setting name="Wait">
                {WAITS.map((wait) => (
                  <button key={wait} type="button" aria-pressed={(player.wait ?? 0) === wait} onClick={() => onChange({ ...player, wait: wait || undefined })}>
                    {wait === 0 ? 'Go now' : `${wait}s`}
                  </button>
                ))}
              </Setting>
            )}
            <label className={styles.field}>
              In your words
              <input
                className={styles.input}
                placeholder="Leave empty to use the sentence above"
                maxLength={120}
                value={player.note ?? ''}
                onFocus={startTyping}
                onChange={(event) => type({ note: event.target.value || undefined })}
              />
            </label>
            <button type="button" className={`${ui.button} ${styles.delete}`} onClick={onDelete}>
              <Trash2 size={17} aria-hidden /> Delete player
            </button>
          </>
        )}

        {tab === 'motion' && (
          <>
            <div className={styles.motions} role="group" aria-label="Motion">
              {MOTIONS.map(({ kind, name, about }) => {
                const next = setMotion(player, kind, players, fieldWidth)
                const isOn = kind === null ? !motion : motion !== undefined && next.start.x === player.start.x && next.start.y === player.start.y
                return (
                  <button key={name} type="button" className={styles.tile} aria-pressed={isOn} onClick={() => onChange(next)}>
                    <strong>{name}</strong>
                    {about}
                  </button>
                )
              })}
            </div>
            {motion && (
              <Setting name="Speed">
                {[false, true].map((fast) => (
                  <button key={String(fast)} type="button" aria-pressed={motion.fast === fast} onClick={() => onChange({ ...player, motion: { ...motion, fast } })}>
                    {fast ? 'Sprint' : 'Jog'}
                  </button>
                ))}
              </Setting>
            )}
            {motion && others.length > 0 && (
              <p className={styles.warning} role="status">
                {others.map(({ label }) => label).join(' and ')} {others.length > 1 ? 'are' : 'is'} in motion too. Only one player can be moving at the snap.
              </p>
            )}
            <p className={styles.about}>
              The play starts before the snap, and the ball is snapped when the motion ends. In man coverage, a defender follows.
            </p>
          </>
        )}

        {tab === 'option' && (
          <>
            {!option && (
              <p className={styles.about}>
                Give {player.label || 'this player'} a second choice. The primary stays as it is, and the switch happens when the defense shows what you pick here.
              </p>
            )}
            <div>
              <h3 className={styles.heading}>Switch to it when</h3>
              <div className={styles.motions} role="group" aria-label="Switch when">
                {WHENS.map(({ when, name, about }) => (
                  <button key={when} type="button" className={styles.tile} aria-pressed={option?.when === when} onClick={() => setWhen(when)}>
                    <strong>{name}</strong>
                    {about}
                  </button>
                ))}
              </div>
            </div>
            {option?.when === 'other' && (
              <label className={styles.field}>
                If…
                <input
                  className={styles.input}
                  placeholder="the end crashes"
                  maxLength={60}
                  value={option.read}
                  onFocus={startTyping}
                  onChange={(event) => type({ option: { ...option, read: event.target.value } })}
                />
              </label>
            )}
            {option && (
              <>
                {renderPicker(asOption(player))}
                <p className={styles.about}>
                  {option.when === 'other'
                    ? 'The app can’t see this read, so against a defense the primary runs. Tap Primary when you watch the play to switch.'
                    : 'Run the play against a defense, and this happens on its own when the read is there.'}
                </p>
                <button type="button" className={`${ui.button} ${styles.delete}`} onClick={() => onChange({ ...player, option: undefined })}>
                  <Trash2 size={17} aria-hidden /> Remove secondary
                </button>
              </>
            )}
          </>
        )}
      </div>
      {next && (
        <div className={styles.footer}>
          <button type="button" className={ui.button} onClick={() => onNext(next)}>
            Next player: {next.label} {needsJob(next) && <i role="img" aria-label="No job yet" />} <ArrowRight size={18} aria-hidden />
          </button>
        </div>
      )}
    </section>
  )
}

const isRound = ({ points }: DraftPlayer) => points.some(({ round }) => round)

function Setting({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={styles.setting}>
      <span>{name}</span>
      <div className={styles.segments} role="group" aria-label={name}>
        {children}
      </div>
    </div>
  )
}

const ROOM = 2

// The shape of an assignment, drawn from the same points that go on the field.
function RoutePicture({ start, preset: { points, pathType } }: { start: Position; preset: Assignment }) {
  const all = curvedPath(start, points).map(toSvg)
  const [xs, ys] = [all.map(({ x }) => x), all.map(({ y }) => y)]
  const size = Math.max(9, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + ROOM * 2
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2 - size / 2
  const [first] = all
  const end = all[all.length - 1]
  const before = all[all.length - 2] ?? { x: end.x, y: end.y + 1 }
  const angle = (Math.atan2(end.y - before.y, end.x - before.x) * 180) / Math.PI
  const unit = size / 14
  const isBlock = pathType === 'block'
  // Pass blockers stay put, so their bar goes just in front of them.
  const tip = all.length > 1 ? end : { x: end.x, y: end.y - unit * 2.4 }
  return (
    <svg viewBox={`${middle(xs)} ${middle(ys)} ${size} ${size}`} style={{ strokeWidth: unit * 0.75 }} aria-hidden="true">
      <polyline points={[...all, tip].map(({ x, y }) => `${x},${y}`).join(' ')} />
      <circle cx={first.x} cy={first.y} r={unit * 1.05} />
      <path
        d={isBlock ? 'M0 -1.7V1.7' : 'M-1.7 -1.6L0 0L-1.7 1.6'}
        transform={`translate(${tip.x} ${tip.y}) rotate(${angle}) scale(${unit})`}
        style={{ strokeWidth: 0.75 }}
      />
    </svg>
  )
}
