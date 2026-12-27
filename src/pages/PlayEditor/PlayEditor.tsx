import { ArrowLeft, Flame, Play as PlayIcon, Trash2, Undo2, X } from 'lucide-react'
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
import ui from '../../components/ui/ui.module.css'
import { screenToField, standardView, toSvg } from '../../engine/coords'
import {
  GROUPS,
  countSide,
  draftToPlay,
  findTarget,
  isSamePosition,
  movePlayer,
  movePoint,
  snapToField,
  type Target,
} from '../../engine/draft'
import { CATEGORIES } from '../../data/book'
import { editorReducer, startEditing } from '../../engine/editor'
import type { Draft, DraftPlayer } from '../../types/draft'
import { canBeHot, type Group, type Position } from '../../types/play'
import { PlayViewer } from '../PlayViewer/PlayViewer'
import styles from './PlayEditor.module.css'

// How close a tap must be to grab something, in yards. Wider when a tap can't
// also mean "put something here".
const GRAB_RADIUS = 1.3
const SELECT_RADIUS = 3

type Drag = Target & { from: Position; last: Position; moved: boolean }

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

  // Where the pointer is on the field, and how much of the field is on screen.
  function pointerPosition(event: PointerEvent<SVGSVGElement>) {
    const field = event.currentTarget
    const matrix = field.getScreenCTM() ?? new DOMMatrix()
    const { top, bottom } = field.getBoundingClientRect()
    return {
      at: screenToField(event.clientX, event.clientY, matrix),
      visible: {
        back: screenToField(0, bottom, matrix).y,
        front: screenToField(0, top, matrix).y,
      },
    }
  }

  function handlePointerDown(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || event.button !== 0) return
    setError('')
    const { at, visible } = pointerPosition(event)
    const radius = adding || selected ? GRAB_RADIUS : SELECT_RADIUS
    const target = findTarget(players, selectedId, at, radius)

    if (target) {
      const { player, pointIndex } = target
      const last = pointIndex === null ? player.start : player.points[pointIndex]
      drag.current = { ...target, from: at, last, moved: false }
      event.currentTarget.setPointerCapture(event.pointerId)
    } else if (adding || selected) {
      press.current = snapToField(at, visible, fieldWidth)
    }
  }

  function select(player: DraftPlayer) {
    setAdding(null)
    dispatch({ type: 'select', id: player.id })
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    const current = drag.current
    if (!current || !event.isPrimary) return
    const { at, visible } = pointerPosition(event)
    const { player, pointIndex, from } = current
    const origin = pointIndex === null ? player.start : player.points[pointIndex]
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
        pointIndex === null
          ? movePlayer(player, to, fieldWidth)
          : movePoint(player, pointIndex, to),
      sameStep: current.moved,
    })
    drag.current = { ...current, last: to, moved: true }
  }

  function handlePointerUp(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary) return
    const at = press.current
    if (drag.current && !drag.current.moved) select(drag.current.player)
    else if (at && adding) dispatch({ type: 'place', group: adding, at })
    else if (at && selected) dispatch({ type: 'addPoint', at })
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
    : selected
      ? 'Tap the field to draw the path. Drag the player or a point to move it.'
      : players.length > 0
        ? 'Tap a player to draw a route or block.'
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
            {players.map((player) => (
              <Route
                key={player.id}
                path={[player.start, ...player.points]}
                type={player.pathType}
                watch={player.hot}
              />
            ))}
            {selected && <Selection player={selected} />}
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
                <h2>Player</h2>
                <input
                  className={styles.label}
                  aria-label="Player label"
                  maxLength={2}
                  value={selected.label}
                  onChange={(event) => change({ label: event.target.value })}
                />
              </label>
              {canBeHot(selected.group, teamSize) && (
                <button
                  type="button"
                  className={`${ui.button} ${styles.hotButton}`}
                  aria-label="Hot receiver"
                  aria-pressed={selected.hot}
                  onClick={() => dispatch({ type: 'toggleHot' })}
                >
                  <Flame size={18} aria-hidden /> Hot
                </button>
              )}
              <button
                type="button"
                className={ui.button}
                onClick={() => dispatch({ type: 'select', id: null })}
              >
                Done
              </button>
            </div>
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
