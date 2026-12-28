import { ArrowLeft, Check, Flame, Pencil, Play as PlayIcon, Trash2, Undo2, X } from 'lucide-react'
import { useEffect, useMemo, useReducer, useRef, useState, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { useBlocker } from 'react-router'
import { Field } from '../../components/Field/Field'
import { useZoom } from '../../components/Field/useZoom'
import { ZoomButtons } from '../../components/Field/ZoomButtons'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayInfo } from '../../components/PlayInfo/PlayInfo'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { Route } from '../../components/Route/Route'
import { ZoneBubble } from '../../components/ZoneBubble/ZoneBubble'
import ui from '../../components/ui/ui.module.css'
import { VIEW_FRONT, screenToField, standardView, toSvg } from '../../engine/coords'
import {
  GROUPS,
  countSide,
  draftToPlay,
  findTarget,
  findZone,
  giveJob,
  handleOf,
  isSamePosition,
  movePlayer,
  movePoint,
  moveZone,
  pointsOf,
  positionOf,
  snapToField,
  type Target,
} from '../../engine/draft'
import { CATEGORIES } from '../../data/book'
import { formationsFor, lineUpIn } from '../../data/formations'
import { editorReducer, startEditing } from '../../engine/editor'
import { zonesOf } from '../../engine/zones'
import type { Draft, DraftPlayer } from '../../types/draft'
import { canBeHot, type Group, type Position, type Side } from '../../types/play'
import { PlayViewer } from '../PlayViewer/PlayViewer'
import styles from './PlayEditor.module.css'

// How close a tap must be to grab something. In pixels, the size of a fingertip or a
// mouse's aim, so it doesn't shrink with the field. While a tap puts something down,
// it's in yards and tight, so a guard can go right next to the center.
const REACH = { touch: 24, mouse: 14 }
const PLACING_REACH = 1.3
// How far a finger slides, in pixels, before a tap becomes a drag.
const DRAG_START = 6

type Drag = Target & {
  from: Position
  // Where it was when it was grabbed.
  origin: Position
  last: Position
  pressed: { x: number; y: number }
  moved: boolean
}

type PlayEditorProps = {
  draft: Draft
  // Returns false if the play could not be saved.
  onSave: (draft: Draft) => boolean
  onSaved: () => void
  onClose: () => void
}

export function PlayEditor({ draft: opened, onSave, onSaved, onClose }: PlayEditorProps) {
  // Kept from when the editor opened, so saving doesn't change what we compare to.
  const [initial] = useState(opened)
  const [{ draft, selectedId, past }, dispatch] = useReducer(editorReducer, initial, startEditing)
  const [adding, setAdding] = useState<Group | null>(null)
  // Taps add to the selected player's path. Otherwise a tap only selects.
  const [drawing, setDrawing] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState('')
  // Set once, so the field doesn't zoom while a player is being dragged.
  const [whole] = useState(() =>
    standardView(
      opened.players.flatMap(({ start, points }) => [start, ...points]),
      opened.fieldWidth,
    ),
  )
  const drag = useRef<Drag | null>(null)
  // Where an empty spot was pressed. Used when the finger lifts, if it wasn't a pinch.
  const press = useRef<Position | null>(null)
  const isDrawing = drawing && selectedId !== null
  const { area, view, isZoomed, canZoomIn, zoomBy } = useZoom(whole, { onTakeOver: dropTouch })
  const saved = useRef(false)
  const nameInput = useRef<HTMLInputElement>(null)

  const { players, teamSize, fieldWidth } = draft
  const selected = players.find((player) => player.id === selectedId)
  const changed = JSON.stringify(draft) !== JSON.stringify(initial)

  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  // Asks before any way out of the page: Close, or the browser's back button.
  const blocker = useBlocker(() => changed && !saved.current)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm('Leave without saving your changes?')) blocker.proceed()
    else blocker.reset()
  }, [blocker])

  const preview = useMemo(() => draftToPlay(draft), [draft])
  const zones = useMemo(() => zonesOf(preview), [preview])
  // Kept below the top of the whole field, so it can always be reached.
  const handle = selected ? handleOf(selected, VIEW_FRONT - whole.y, fieldWidth) : null

  // Where the pointer is on the field, and how much of the field is on screen.
  function pointerPosition(event: PointerEvent<SVGSVGElement>) {
    const field = event.currentTarget
    const matrix = field.getScreenCTM() ?? new DOMMatrix()
    const { top, bottom } = field.getBoundingClientRect()
    return {
      at: screenToField(event.clientX, event.clientY, matrix),
      // Yards to a pixel.
      scale: 1 / matrix.a,
      visible: {
        back: screenToField(0, bottom, matrix).y,
        front: screenToField(0, top, matrix).y,
      },
    }
  }

  function handlePointerDown(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || event.button !== 0) return
    setError('')
    const { at, scale, visible } = pointerPosition(event)
    const placing = adding !== null || isDrawing
    const reach = placing ? PLACING_REACH : scale * (event.pointerType === 'mouse' ? REACH.mouse : REACH.touch)
    // A path can go right past a teammate, so only the player being drawn can be grabbed.
    const target =
      findTarget(isDrawing && selected ? [selected] : players, selectedId, at, reach, handle) ??
      (placing ? null : findZone(players, zones, selectedId, at))

    if (target) {
      const origin = positionOf(target, handle)
      const pressed = { x: event.clientX, y: event.clientY }
      drag.current = { ...target, from: at, origin, last: origin, pressed, moved: false }
      event.currentTarget.setPointerCapture(event.pointerId)
    } else {
      press.current = snapToField(at, visible, fieldWidth)
    }
  }

  function select(player: DraftPlayer) {
    setAdding(null)
    if (player.id !== selectedId) setDrawing(false)
    dispatch({ type: 'select', id: player.id })
  }

  function deselect() {
    setDrawing(false)
    dispatch({ type: 'select', id: null })
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    const current = drag.current
    if (!current || !event.isPrimary) return
    const { at, visible } = pointerPosition(event)
    const { player, part, from, origin, pressed } = current
    const slid = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y)
    if (!current.moved && slid < DRAG_START) return
    const to = snapToField(
      { x: origin.x + at.x - from.x, y: origin.y + at.y - from.y },
      visible,
      fieldWidth,
    )
    if (isSamePosition(to, current.last)) return

    if (!current.moved) select(player)
    dispatch({
      type: 'update',
      player:
        part === 'start'
          ? movePlayer(player, to, fieldWidth)
          : part === 'zone'
            ? moveZone(player, to)
            : part === 'handle'
              ? { ...player, points: [...player.points, to] }
              : movePoint(player, part, to),
      sameStep: current.moved,
    })
    drag.current = { ...current, last: to, moved: true }
  }

  function handlePointerUp(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary) return
    const at = press.current
    if (drag.current && !drag.current.moved) {
      select(drag.current.player)
      // Tapping the handle instead of dragging it starts drawing by taps.
      if (drag.current.part === 'handle') setDrawing(true)
    } else if (at && adding) dispatch({ type: 'place', group: adding, at })
    else if (at && isDrawing) dispatch({ type: 'addPoint', at })
    else if (at && selected) deselect()
    drag.current = null
    press.current = null
  }

  // A second finger landed, so the first one wasn't drawing. Puts back anything it moved.
  function dropTouch() {
    if (drag.current?.moved) dispatch({ type: 'undo' })
    drag.current = null
    press.current = null
  }

  function change(changes: Partial<DraftPlayer>) {
    if (selected) dispatch({ type: 'update', player: { ...selected, ...changes } })
  }

  // Replaces that side's players. Undo brings them back.
  function lineUp(name: string) {
    setAdding(null)
    setError('')
    dispatch({ type: 'setPlayers', players: lineUpIn(players, name, fieldWidth) })
  }

  function save() {
    if (!draft.name.trim()) {
      // The name box is hidden on a sideways phone while a player is selected.
      flushSync(() => dispatch({ type: 'select', id: null }))
      nameInput.current?.focus()
      return setError('Give the play a name first.')
    }
    if (players.length === 0) return setError('Add at least one player first.')
    if (!onSave({ ...draft, name: draft.name.trim() }))
      return setError(
        "Your browser wouldn't save the play. Its storage may be full or turned off.",
      )
    saved.current = true
    onSaved()
  }

  if (previewing) {
    return (
      <>
        <PageHeader
          start={
            <button
              type="button"
              className={`${ui.iconButton} ${ui.plain}`}
              aria-label="Back to editing"
              onClick={() => setPreviewing(false)}
            >
              <ArrowLeft aria-hidden />
            </button>
          }
          title={preview.name}
          subtitle="Preview"
          info={<PlayInfo play={preview} />}
        />
        <main>
          <PlayViewer play={preview} showBothSides />
        </main>
      </>
    )
  }

  const hint = adding
    ? `Tap the field to place a ${adding}.`
    : isDrawing
      ? 'Tap the field to add to the path. Press Draw again when it’s done.'
      : selected?.job === 'zone'
        ? 'Drag the bubble to where he covers. Tap an empty spot when you’re done.'
        : selected
          ? 'Drag the + to draw his path. Drag him, or a point, to move it.'
          : players.length > 0
            ? 'Tap a player to give him a path or a job. Drag to move him.'
            : formationsFor('offense', teamSize).length > 0
              ? 'Pick a formation to start from, or place players one at a time.'
              : 'Pick a position below, then tap the field to place a player.'

  return (
    <>
      <PageHeader
        start={
          <button
            type="button"
            className={`${ui.iconButton} ${ui.plain}`}
            aria-label="Close"
            onClick={onClose}
          >
            <X aria-hidden />
          </button>
        }
        title={opened.name ? 'Edit play' : 'New play'}
      >
        <button
          type="button"
          className={ui.iconButton}
          aria-label="Undo"
          disabled={past.length === 0}
          onClick={() => dispatch({ type: 'undo' })}
        >
          <Undo2 size={20} aria-hidden />
        </button>
        <button
          type="button"
          className={ui.iconButton}
          aria-label="Watch it"
          disabled={players.length === 0}
          onClick={() => setPreviewing(true)}
        >
          <PlayIcon size={20} aria-hidden />
        </button>
        <button type="button" className={`${ui.button} ${ui.primary}`} onClick={save}>
          Save
        </button>
      </PageHeader>

      <main className={styles.editor}>
        <div className={`${styles.details} ${selected ? styles.whileSelected : ''}`}>
          <input
            ref={nameInput}
            className={styles.name}
            aria-label="Play name"
            placeholder="Play name"
            maxLength={40}
            value={draft.name}
            onChange={(event) => {
              setError('')
              dispatch({ type: 'rename', name: event.target.value })
            }}
          />
          <input
            className={styles.name}
            aria-label="Description"
            placeholder="What is this play?"
            maxLength={100}
            value={draft.description}
            onChange={(event) =>
              dispatch({ type: 'describe', description: event.target.value })
            }
          />
          <div className={styles.segments} role="group" aria-label="Play type">
            {CATEGORIES.map(({ category, title }) => (
              <button
                key={category}
                type="button"
                aria-pressed={draft.category === category}
                onClick={() => dispatch({ type: 'setCategory', category })}
              >
                {title}
              </button>
            ))}
          </div>
        </div>

        <div ref={area} className={`${styles.canvas} ${fieldWidth < 45 ? styles.narrow : ''}`}>
          <Field
            view={view}
            fieldWidth={fieldWidth}
            className={styles.field}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={dropTouch}
          >
            {zones.map((zone) => (
              <ZoneBubble
                key={zone.playerId}
                zone={zone}
                picked={zone.playerId === selectedId}
                quiet={selected !== undefined && zone.playerId !== selectedId}
              />
            ))}
            {players.map((player) => (
              <Route
                key={player.id}
                path={[player.start, ...pointsOf(player)]}
                type={player.pathType}
                watch={player.hot}
              />
            ))}
            {selected && <Selection player={selected} />}
            {handle && <Handle at={handle} on={isDrawing} />}
            {players.map((player) => (
              <PlayerMarker key={player.id} player={player} watch={player.hot} />
            ))}
          </Field>
          <ZoomButtons
            isZoomed={isZoomed}
            canZoomIn={canZoomIn}
            zoomBy={zoomBy}
            className={styles.zoom}
          />
        </div>

        {error ? (
          <p className={`${styles.hint} ${styles.error}`} role="alert">
            {error}
          </p>
        ) : (
          <p className={styles.hint} aria-live="polite">
            {hint}
          </p>
        )}

        {/* One set of tools at a time: the selected player's, or adding players. */}
        {selected ? (
          <div className={styles.tools}>
            <div className={styles.toolsHeader}>
              <label className={styles.playerLabel}>
                <input
                  className={styles.label}
                  aria-label="Player label"
                  maxLength={2}
                  value={selected.label}
                  onChange={(event) => change({ label: event.target.value })}
                />
              </label>
              <button
                type="button"
                className={`${ui.button} ${styles.toggle}`}
                aria-label="Draw path"
                aria-pressed={drawing}
                onClick={() => setDrawing(!drawing)}
              >
                <Pencil size={18} aria-hidden /> Draw
              </button>
              {canBeHot(selected.group, teamSize) && (
                <button
                  type="button"
                  className={`${ui.button} ${styles.toggle}`}
                  aria-label="Hot receiver"
                  aria-pressed={selected.hot}
                  onClick={() => dispatch({ type: 'toggleHot' })}
                >
                  <Flame size={18} aria-hidden /> Hot
                </button>
              )}
              <button
                type="button"
                className={`${ui.button} ${styles.done}`}
                onClick={deselect}
              >
                <Check size={18} aria-hidden /> Done
              </button>
            </div>
            {selected.side === 'offense' ? (
              <div className={styles.setting}>
                <span>Path</span>
                <div className={styles.segments} role="group" aria-label="Path">
                  {(['route', 'block'] as const).map((pathType) => (
                    <button
                      key={pathType}
                      type="button"
                      aria-pressed={selected.pathType === pathType}
                      onClick={() => change({ pathType })}
                    >
                      {pathType === 'route' ? 'Route' : 'Block'}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className={styles.setting}>
                <span>Job</span>
                <div className={styles.segments} role="group" aria-label="Job">
                  {(['rush', 'man', 'zone'] as const).map((job) => (
                    <button
                      key={job}
                      type="button"
                      aria-pressed={selected.job === job}
                      onClick={() => change(giveJob(selected, job, fieldWidth))}
                    >
                      {job[0].toUpperCase() + job.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className={styles.setting}>
              <span>Speed</span>
              <div className={styles.segments} role="group" aria-label="Speed">
                {(['slow', 'normal', 'fast'] as const).map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    aria-pressed={selected.speed === speed}
                    onClick={() => change({ speed })}
                  >
                    {speed[0].toUpperCase() + speed.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.actions}>
              <button
                type="button"
                className={ui.button}
                disabled={selected.points.length === 0}
                onClick={() => change({ points: selected.points.slice(0, -1) })}
              >
                Delete last point
              </button>
              <button
                type="button"
                className={ui.button}
                onClick={() => dispatch({ type: 'removePlayer' })}
              >
                <Trash2 size={18} aria-hidden /> Delete player
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.tools}>
            {(['offense', 'defense'] as const).map((side) => (
              <div key={side} role="group" aria-label={`Add ${side}`}>
                <div className={styles.toolsHeader}>
                  <h2>{side === 'offense' ? 'Add offense' : 'Add defense'}</h2>
                  <span className={styles.count}>
                    {countSide(players, side)} of {teamSize}
                  </span>
                  <FormationPicker side={side} teamSize={teamSize} onPick={lineUp} />
                </div>
                <div className={styles.positions}>
                  {GROUPS[side].map((group) => (
                    <button
                      key={group}
                      type="button"
                      className={ui.button}
                      aria-pressed={adding === group}
                      disabled={countSide(players, side) >= teamSize}
                      onClick={() => setAdding(adding === group ? null : group)}
                    >
                      {group}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </>
  )
}

type FormationPickerProps = { side: Side; teamSize: number; onPick: (name: string) => void }

// The phone's own list. It always reads "Formation", since players can be moved after.
function FormationPicker({ side, teamSize, onPick }: FormationPickerProps) {
  const formations = formationsFor(side, teamSize)
  if (formations.length === 0) return null
  return (
    <select
      className={`${ui.button} ${styles.formation}`}
      aria-label={`Line up the ${side}`}
      value=""
      onChange={(event) => onPick(event.target.value)}
    >
      <option value="" disabled>
        Formation…
      </option>
      {formations.map(({ name }) => (
        <option key={name}>{name}</option>
      ))}
    </select>
  )
}

// The + that adds to a path: drag it, or tap it and then tap along the path.
function Handle({ at, on }: { at: Position; on: boolean }) {
  const { x, y } = toSvg(at)
  return (
    <g className={`${styles.plus} ${on ? styles.on : ''}`} data-handle transform={`translate(${x} ${y})`}>
      <circle r={0.9} />
      <path d="M-0.45 0 H0.45 M0 -0.45 V0.45" />
    </g>
  )
}

// A ring around the selected player and a handle on each point of his path.
function Selection({ player }: { player: DraftPlayer }) {
  const start = toSvg(player.start)
  return (
    <>
      <circle className={styles.ring} cx={start.x} cy={start.y} r={1.4} />
      {player.points.map((point, index) => {
        const { x, y } = toSvg(point)
        return <circle key={index} className={styles.handle} cx={x} cy={y} r={0.4} />
      })}
    </>
  )
}
