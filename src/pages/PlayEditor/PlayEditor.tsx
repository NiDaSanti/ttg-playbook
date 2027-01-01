import { ArrowLeft, Box, FlipVertical2, Map as MapIcon, Play as PlayIcon, Redo2, Square, Undo2, X } from 'lucide-react'
import { useEffect, useMemo, useReducer, useRef, useState, type PointerEvent } from 'react'
import { useBlocker } from 'react-router'
import { Field } from '../../components/Field/Field'
import { FieldNote } from '../../components/FieldNote/FieldNote'
import { useZoom } from '../../components/Field/useZoom'
import { ZoomButtons } from '../../components/Field/ZoomButtons'
import { BallPath } from '../../components/BallPath/BallPath'
import { KickPath } from '../../components/KickPath/KickPath'
import { MatchupLine } from '../../components/MatchupLine/MatchupLine'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayInfo } from '../../components/PlayInfo/PlayInfo'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { PlayerPaths } from '../../components/PlayerPaths/PlayerPaths'
import { ReadBadge } from '../../components/ReadBadge/ReadBadge'
import { RuleFlag } from '../../components/RuleFlag/RuleFlag'
import { SpeedPicker } from '../../components/SpeedPicker/SpeedPicker'
import { ZoneBubble } from '../../components/ZoneBubble/ZoneBubble'
import ui from '../../components/ui/ui.module.css'
import { formationsFor, lineUpIn, type Formation } from '../../data/formations'
import { setUp, specialsFor, type Special } from '../../data/specials'
import { isFlag } from '../../data/starters'
import { areaFrom, giveArea } from '../../engine/areas'
import { conceptsFor, runConcept } from '../../engine/concepts'
import { VIEW_FRONT, screenToField, standardView, toSvg } from '../../engine/coords'
import {
  asOption,
  bendLeg,
  draftToPlay,
  findTarget,
  findZone,
  fromOption,
  handleOf,
  isSamePosition,
  legsOf,
  movePlayer,
  movePoint,
  moveZone,
  pointsOf,
  positionOf,
  setMotion,
  snapToField,
  taughtSide,
  type Target,
} from '../../engine/draft'
import { editorReducer, startEditing, type EditorAction } from '../../engine/editor'
import { runGauntlet, type Test } from '../../engine/gauntlet'
import type { Score } from '../../engine/judge'
import { link, pairsOf } from '../../engine/matchmaking'
import { standingsFor } from '../../engine/challenges'
import { bendOf, curvedPath, fitStroke } from '../../engine/curve'
import { LANDMARKS } from '../../engine/landmarks'
import { runLineCall } from '../../engine/lineCalls'
import { formatOf, type Format } from '../../engine/league'
import { describeOutcome, runAlone } from '../../engine/matchup'
import { quarterbackOf, stepsOf } from '../../engine/moves'
import { canCall, problemsIn } from '../../engine/rules'
import { zonesOf } from '../../engine/zones'
import { log } from '../../log'
import { playSound } from '../../sound/player'
import type { Draft, DraftPlayer } from '../../types/draft'
import type { Group, Kick, Play, Position, Side } from '../../types/play'
import { PlayViewer } from '../PlayViewer/PlayViewer'
import { useBadges } from '../../store/badges'
import { useLeague } from '../../store/league'
import { Challenges, Ideas, NextGoal, Won } from './Goals'
import { NotesPanel } from './NotesPanel'
import { LiveRun, LiveRun3D } from './LiveRun'
import { MatchPanel } from './MatchPanel'
import { PlayPanel, type Section } from './PlayPanel'
import { RulesPanel } from './RulesPanel'
import { StepRail } from './StepRail'
import type { Step } from './steps'
import { dropUnfinished, keepUnfinished } from '../../store/unfinished'
import { PlayerPanel, type Tab } from './PlayerPanel'
import { Scoreboard } from './Scoreboard'
import { useJudge } from './useJudge'
import styles from './PlayEditor.module.css'

// How close a tap must be to grab something. In pixels, the size of a fingertip or a
// mouse's aim, so it doesn't shrink with the field. While a tap puts something down,
// it's in yards and tight, so a guard can go right next to the center.
const REACH = { touch: 24, mouse: 14 }
const PLACING_REACH = 1.3
// How far a finger slides, in pixels, before a tap becomes a drag.
const DRAG_START = 6
// For plays made by Surprise me, and how often one has motion.
const NICKNAMES = ['Thunder', 'Rocket', 'Midnight', 'Turbo', 'Ghost', 'Gator', 'Lightning', 'Taco', 'Buffalo', 'Ninja', 'Neon', 'Tornado', 'Dragon', 'Banana', 'Maverick', 'Comet']
const MOTION = 0.35

type Drag = Target & {
  // The player as he really is. `player` may be showing his option.
  whole: DraftPlayer
  from: Position
  // Where it was when it was grabbed.
  origin: Position
  last: Position
  pressed: { x: number; y: number }
  moved: boolean
}

type PlayEditorProps = {
  draft: Draft
  // It was picked up again, so it's already different from what's saved.
  isUnsaved?: boolean
  // Work from before that was never saved, to offer back.
  unfinished?: Draft
  onResume: () => void
  onForget: () => void
  // Returns false if the play could not be saved.
  onSave: (draft: Draft) => boolean
  onSaved: (draft: Draft) => void
  onClose: () => void
}

export function PlayEditor({ draft: opened, isUnsaved = false, unfinished, onResume, onForget, onSave, onSaved, onClose }: PlayEditorProps) {
  // Kept from when the editor opened, so saving doesn't change what we compare to.
  const [initial] = useState(opened)
  const [{ draft, selectedId, past, future }, send] = useReducer(editorReducer, initial, startEditing)
  const dispatch = (action: EditorAction) => {
    logEdit(action, draft)
    send(action)
  }
  const [adding, setAdding] = useState<Group | null>(null)
  // Taps add to the selected player's path. Otherwise a tap only selects.
  const [drawing, setDrawing] = useState(false)
  // Tracing the edge of a defender's zone.
  const [outlining, setOutlining] = useState(false)
  const [step, setStep] = useState<Step>('line')
  // On an upright tablet, the panel can be pulled up over the field.
  const [isTall, setIsTall] = useState(false)
  const [side, setSide] = useState<Side>(taughtSide(initial))
  // On the Match up step: who was picked, where the line is being dragged to, and what just happened.
  const [picked, setPicked] = useState<string>()
  const [lead, setLead] = useState<Position>()
  const [said, setSaid] = useState('')
  const [tab, setTab] = useState<Tab>('assignment')
  // Watching the play alone, or against one of its tests.
  const [previewing, setPreviewing] = useState<'alone' | Test>()
  // Running right on the field: against who's drawn there, or against one of the tests.
  const [running, setRunning] = useState<'mine' | Play>()
  // Kept between runs, so the next one looks the same.
  const [is3D, setIs3D] = useState(false)
  // Which part of the Assign step is open. Kept here so it's the same after setting a player.
  const [section, setSection] = useState<Section>('players')
  // The name Surprise me gave it, so the next one can replace it.
  const [madeUp, setMadeUp] = useState('')
  const [error, setError] = useState('')
  // The spots that have to be in view. The same until the field changes or a kicking play is lined
  // up, so it doesn't zoom while a player is being dragged.
  const [framed, setFramed] = useState(() => spotsIn(initial.players, initial.kick))
  const { players, fieldWidth } = draft
  const whole = useMemo(
    () =>
      standardView(framed, fieldWidth),
    [framed, fieldWidth],
  )
  const kind = formatOf({ playersPerSide: draft.teamSize, fieldWidth, format: draft.format })
  const drag = useRef<Drag | null>(null)
  // Where an empty spot was pressed. Used when the finger lifts, if it wasn't a pinch.
  const press = useRef<Position | null>(null)
  // A route being traced with a finger, and whether it replaces the old one.
  const stroke = useRef<{ line: Position[]; isAgain: boolean; pressed: { x: number; y: number }; moved: boolean } | null>(null)
  // A note being dragged, and where on it the finger is.
  const noteDrag = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null)
  // The spot a kick comes down, being dragged.
  const kickDrag = useRef<{ moved: boolean } | null>(null)
  const [sketch, setSketch] = useState<Position[]>()
  const isMatching = step === 'match' && selectedId === null
  const isOutlining = outlining && selectedId !== null
  const isDrawing = drawing && selectedId !== null && !isOutlining
  const { area, view, isZoomed, canZoomIn, zoomBy } = useZoom(whole, { onTakeOver: dropTouch })
  const saved = useRef(false)
  const nameInput = useRef<HTMLInputElement>(null)

  const selected = players.find((player) => player.id === selectedId)
  // On the Option tab, drawing changes his second assignment instead of his first.
  const isOption = tab === 'option' && selected?.option !== undefined
  const shown = selected && (isOption ? asOption(selected) : selected)
  const changed = isUnsaved || JSON.stringify(draft) !== JSON.stringify(initial)

  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  // Kept as it changes, a moment after the last one.
  useEffect(() => {
    if (!changed) return
    const timer = setTimeout(() => !saved.current && keepUnfinished(draft), 300)
    return () => clearTimeout(timer)
  }, [changed, draft])

  // Asks before any way out of the page: Close, or the browser's back button.
  const blocker = useBlocker(() => changed && !saved.current)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm('Leave without saving your changes?')) {
      saved.current = true
      dropUnfinished(initial.id)
      blocker.proceed()
    } else blocker.reset()
  }, [blocker, initial.id])

  useEffect(() => {
    if (!running) return
    log('runStarted', { against: running === 'mine' ? 'whoever is drawn' : running.name })
    return () => log('runStopped')
  }, [running])

  const preview = useMemo(() => draftToPlay(draft), [draft])
  const zones = useMemo(() => zonesOf(preview), [preview])
  const allows = useLeague(({ league }) => league.allows)
  const problems = useMemo(() => problemsIn(draft, allows), [draft, allows])
  const flagged = new Set(problems.flatMap(({ ids }) => ids))
  // Shown while the coach is working on where the ball goes.
  const isOnBall = step === 'assign' && section === 'order' && !selected
  const steps = isOnBall ? stepsOf(players) : []
  const balls = steps.flatMap(({ player: to, how }, i) => {
    const from = steps.slice(0, i).findLast((one) => one.how !== 'fake')?.player ?? quarterbackOf(players)
    return from ? [{ from, to, how }] : []
  })
  const isWatched = ({ id, hot, carries }: DraftPlayer) => carries || (preview.passTo ? id === preview.passTo : hot)
  const hasBothSides = players.some((player) => player.side === 'offense') && players.some((player) => player.side === 'defense')
  // What's running, worked out again with each change.
  const live = useMemo((): Test | undefined => {
    if (!running || preview.category === 'special-teams' || (running === 'mine' && !hasBothSides)) return undefined
    const theirs = preview.category === 'defense' ? 'offense' : 'defense'
    const opponent: Play = running === 'mine' ? { ...preview, category: theirs, name: `the ${theirs}` } : running
    return runGauntlet(preview, [opponent])[0]
  }, [running, preview, hasBothSides])
  // Nobody on defense yet, so it's just the throw.
  const kicker = players.find(({ id }) => id === draft.kick?.by)
  const shownRun = useMemo(() => live?.matchup ?? (running ? runAlone(preview) : undefined), [live, running, preview])
  // The score as it's drawn, and the challenges it's closing in on.
  const { badges, earn } = useBadges()
  const [won, setWon] = useState<string[]>([])
  // The last idea the app came up with. Badges are for the coach's own.
  const [idea, setIdea] = useState<DraftPlayer[]>()
  const judged = useJudge(draft, award)
  const { scores, settled } = judged
  const earned = useMemo(() => new Set(badges.map(({ id }) => id)), [badges])
  const standings = useMemo(() => (scores ? standingsFor(scores, draft) : []), [scores, draft])
  const isOurs = draft.category !== 'special-teams'
  function award(tests: Score[]) {
    // Opening a play that's already good doesn't win anything.
    if (!changed || players === idea) return
    const met = standingsFor(tests, draft).filter(({ isMet }) => isMet).map(({ id }) => id)
    const fresh = earn(met, draft.name.trim() || 'A play with no name')
    if (fresh.length > 0) setWon(fresh)
  }
  // Kept below the top of the whole field, so it can always be reached.
  const handle =
    shown && tab !== 'motion' && (tab !== 'option' || isOption) ? handleOf(shown, VIEW_FRONT - whole.y, fieldWidth) : null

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
    // Everyone is away from where they were drawn, so a tap only stops it.
    if (running) return setRunning(undefined)
    const { at, scale, visible } = pointerPosition(event)
    if (isMatching) {
      const target = findTarget(players, null, at, scale * (event.pointerType === 'mouse' ? REACH.mouse : REACH.touch))
      if (target) {
        const pressed = { x: event.clientX, y: event.clientY }
        drag.current = { ...target, whole: target.player, from: at, origin: at, last: at, pressed, moved: false }
        event.currentTarget.setPointerCapture(event.pointerId)
      } else press.current = at
      return
    }
    if (isOutlining) {
      stroke.current = { line: [at], isAgain: true, pressed: { x: event.clientX, y: event.clientY }, moved: false }
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    const placing = adding !== null || isDrawing
    const reach = placing ? PLACING_REACH : scale * (event.pointerType === 'mouse' ? REACH.mouse : REACH.touch)
    // A path can go right past a teammate, so only the player being drawn can be grabbed.
    const isOnNote = (event.target as Element).closest('[data-note]') !== null
    const target =
      findTarget(
        isDrawing && shown ? [shown] : players.map((player) => (player.id === shown?.id ? shown : player)),
        selectedId,
        at,
        reach,
        handle,
      ) ??
      (placing || isOnNote ? null : findZone(players, zones, selectedId, at))

    // The returner stands right on the target, so it only wins over a player while the kick is
    // what's being set.
    const { kick } = draft
    if (kick && kick.type !== 'field-goal' && !placing && (!target || target.part === 'zone' || (step === 'assign' && section === 'kick' && !selected)) && Math.hypot(kick.to.x - at.x, kick.to.y - at.y) < Math.max(2, reach)) {
      kickDrag.current = { moved: false }
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }

    // In Draw, a finger that slides traces the route: on from its end, or again from the player.
    if (isDrawing && shown && (!target || target.part === 'start' || target.part === 'handle')) {
      const isAgain = target?.part === 'start'
      const last = shown.points.at(-1)
      const from = isAgain || !last ? shown.start : { x: last.x, y: last.y }
      stroke.current = { line: [from], isAgain, pressed: { x: event.clientX, y: event.clientY }, moved: false }
      press.current = target ? null : snapToField(at, visible, fieldWidth)
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }

    if (target) {
      const origin = positionOf(target, handle)
      const pressed = { x: event.clientX, y: event.clientY }
      const real = players.find(({ id }) => id === target.player.id) ?? target.player
      drag.current = { ...target, whole: real, from: at, origin, last: origin, pressed, moved: false }
      event.currentTarget.setPointerCapture(event.pointerId)
    } else {
      // Drawn on top of zones, so a note wins over a bubble but not over a player.
      const id = placing ? undefined : (event.target as Element).closest('[data-note]')?.getAttribute('data-note')
      const note = draft.notes?.find((other) => other.id === id)
      if (note) {
        noteDrag.current = { id: note.id, dx: note.x - at.x, dy: note.y - at.y, moved: false }
        event.currentTarget.setPointerCapture(event.pointerId)
      } else press.current = snapToField(at, visible, fieldWidth)
    }
  }

  function select(player: DraftPlayer) {
    setAdding(null)
    if (player.id !== selectedId) {
      setDrawing(false)
      setOutlining(false)
      setTab('assignment')
    }
    dispatch({ type: 'select', id: player.id })
  }

  function deselect() {
    setDrawing(false)
    setOutlining(false)
    dispatch({ type: 'select', id: null })
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    const traced = stroke.current
    if (traced && event.isPrimary) {
      if (!traced.moved && Math.hypot(event.clientX - traced.pressed.x, event.clientY - traced.pressed.y) < DRAG_START) return
      const { at, visible } = pointerPosition(event)
      const inside = {
        x: Math.min(fieldWidth - 1, Math.max(1, at.x)),
        // A zone is on the defense's side of the line.
        y: Math.min(visible.front - 1, Math.max(isOutlining ? 0 : visible.back + 1, at.y)),
      }
      stroke.current = { ...traced, line: [...traced.line, inside], moved: true }
      setSketch(stroke.current.line)
      return
    }
    if (kickDrag.current && event.isPrimary && draft.kick) {
      const { at, visible } = pointerPosition(event)
      const to = snapToField({ x: at.x, y: Math.max(1, at.y) }, visible, fieldWidth)
      if (isSamePosition(to, draft.kick.to)) return
      dispatch({ type: 'setKick', kick: { ...draft.kick, to }, sameStep: kickDrag.current.moved })
      kickDrag.current = { moved: true }
      return
    }
    const held = noteDrag.current
    if (held && event.isPrimary) {
      const { at, visible } = pointerPosition(event)
      const to = snapToField({ x: at.x + held.dx, y: at.y + held.dy }, visible, fieldWidth)
      const note = draft.notes?.find(({ id }) => id === held.id)
      if (!note || isSamePosition(to, note)) return
      dispatch({ type: 'setNotes', notes: (draft.notes ?? []).map((other) => (other === note ? { ...note, ...to } : other)), sameStep: held.moved })
      noteDrag.current = { ...held, moved: true }
      return
    }
    const current = drag.current
    if (!current || !event.isPrimary) return
    const { at, visible } = pointerPosition(event)
    const { player, whole: real, part, from, origin, pressed } = current
    const slid = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y)
    if (!current.moved && slid < DRAG_START) return
    if (isMatching) {
      drag.current = { ...current, moved: true }
      setPicked(player.id)
      setLead(at)
      return
    }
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
        part === 'start' ? movePlayer(real, to, fieldWidth)
        : part === 'zone' ? moveZone(real, to, fieldWidth)
        : part === 'motion' ? { ...real, motion: real.motion && { ...real.motion, ...to } }
        : redraw(real, part === 'handle' ? { ...player, points: [...player.points, to] } : typeof part === 'object' ? bendLeg(player, part.leg, to) : movePoint(player, part, to)),
      sameStep: current.moved,
    })
    if (part === 'start') log('playerMoving', { player: real.label, side: real.side, at: spotOf(to) })
    drag.current = { ...current, last: to, moved: true }
  }

  // Puts new points on whichever assignment is being drawn.
  const redraw = (player: DraftPlayer, drawn: DraftPlayer) => (isOption ? fromOption(player, drawn) : drawn)

  function handlePointerUp(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary) return
    if (isMatching) return finishMatch(event)
    if (noteDrag.current || kickDrag.current) {
      noteDrag.current = null
      kickDrag.current = null
      return
    }
    const traced = stroke.current
    stroke.current = null
    setSketch(undefined)
    if (traced && isOutlining) {
      const drawnArea = traced.moved && selected ? areaFrom(traced.line, fieldWidth) : undefined
      if (!drawnArea || !selected) return setError('Draw all the way around the area, a little bigger.')
      // It isn't the hook or the flat anymore, but a name the coach typed stays.
      dispatch({ type: 'update', player: { ...giveArea(selected, drawnArea), zoneName: LANDMARKS.some(({ name }) => name === selected.zoneName) ? undefined : selected.zoneName } })
      setOutlining(false)
      return
    }
    if (traced?.moved && selected && shown) {
      press.current = null
      const points = fitStroke(traced.line, (spot) => snapToField(spot, undefined, fieldWidth))
      if (points.length > 0) {
        dispatch({ type: 'update', player: redraw(selected, { ...shown, points: traced.isAgain ? points : [...shown.points, ...points] }) })
      }
      return
    }
    const at = press.current
    if (drag.current?.moved && drag.current.part === 'start') {
      const { whole: { label, side, start }, last } = drag.current
      log('playerMoved', { player: label, side, from: spotOf(start), to: spotOf(last) })
    }
    if (drag.current && !drag.current.moved) {
      select(drag.current.player)
      // Tapping the handle instead of dragging it starts drawing by taps.
      if (drag.current.part === 'handle') setDrawing(true)
    } else if (at && adding) dispatch({ type: 'place', group: adding, at })
    else if (at && isDrawing && selected && shown) {
      if (!isSamePosition(shown.points.at(-1) ?? shown.start, at)) {
        dispatch({ type: 'update', player: redraw(selected, { ...shown, points: [...shown.points, at] }) })
      }
    }
    else if (at && selected) deselect()
    drag.current = null
    press.current = null
  }

  // Lets go of a line on someone, or taps one player and then another.
  function finishMatch(event: PointerEvent<SVGSVGElement>) {
    const from = drag.current
    drag.current = null
    press.current = null
    setLead(undefined)
    if (from?.moved) {
      const { at, scale } = pointerPosition(event)
      const others = players.filter((player) => player.side !== from.player.side)
      const target = findTarget(others, null, at, Math.max(2, scale * REACH.touch))
      if (target) match(from.player.id, target.player.id)
      else setPicked(undefined)
    } else pick(from?.player.id)
  }

  function match(firstId: string, secondId: string) {
    const linked = link(players, firstId, secondId, draft)
    setPicked(undefined)
    setSaid(linked?.text ?? 'Nobody covers the quarterback. Pick a receiver or a blocker.')
    if (linked) dispatch({ type: 'setPlayers', players: linked.players })
  }

  // The second player picked, if they're on the other side, gets matched with the first.
  function pick(id?: string) {
    const first = players.find((player) => player.id === picked)
    const second = players.find((player) => player.id === id)
    if (first && second && first.side !== second.side) return match(first.id, second.id)
    setSaid('')
    setPicked(second === first ? undefined : second?.id)
  }

  function openStep(next: Step) {
    setStep(next)
    setAdding(null)
    setPicked(undefined)
    setSaid('')
  }

  // A second finger landed, so the first one wasn't drawing. Puts back anything it moved.
  function dropTouch() {
    // A line being dragged hasn't changed anything yet.
    if ((drag.current?.moved || noteDrag.current?.moved || kickDrag.current?.moved) && !isMatching) dispatch({ type: 'undo' })
    setLead(undefined)
    setPicked(undefined)
    stroke.current = null
    noteDrag.current = null
    kickDrag.current = null
    setSketch(undefined)
    drag.current = null
    press.current = null
  }

  // Replaces that side's players. Undo brings them back.
  function lineUp(formation: Formation) {
    setAdding(null)
    setError('')
    dispatch({ type: 'setPlayers', players: lineUpIn(players, formation, fieldWidth) })
  }

  // Another kind of football has other players on another field, so it starts from its
  // first formation. Undo brings the old play back.
  function changeFormat({ id, league }: Format) {
    setAdding(null)
    setError('')
    const next = { teamSize: league.playersPerSide, fieldWidth: league.fieldWidth, format: id }
    // Only the hash marks differ, so everyone stays.
    const isSameTeam = next.teamSize === draft.teamSize && next.fieldWidth === fieldWidth && id !== 'passing' && draft.format !== 'passing'
    if (draft.category === 'special-teams' && !isSameTeam) {
      const options = specialsFor(next)
      const same = players.length > 0 ? (options.find(({ name }) => name === draft.name) ?? options[0]) : undefined
      return dispatch({ type: 'setFormat', ...next, ...(same ? setUp(same, next) : { players: [] }) })
    }
    const [formation] = formationsFor(draft.category === 'defense' ? 'defense' : 'offense', next)
    dispatch({
      type: 'setFormat',
      ...next,
      kick: draft.kick,
      players: isSameTeam ? players : players.length > 0 ? lineUpIn([], formation, next.fieldWidth) : [],
    })
  }

  // Both teams at once. The name comes along, unless the coach already gave it one.
  function lineUpSpecial(special: Special) {
    setAdding(null)
    setError('')
    const { kick, players: next } = setUp(special, draft)
    dispatch({ type: 'setKick', kick, players: next })
    setFramed(spotsIn(next, kick))
    setSide(special.side)
    if (!draft.name.trim() || draft.name === madeUp) {
      dispatch({ type: 'rename', name: special.name })
      setMadeUp(special.name)
      dispatch({ type: 'describe', description: special.how })
    }
  }

  // A formation, a concept and a name nobody asked for.
  function surprise() {
    const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]
    const side = draft.category === 'defense' ? 'defense' : 'offense'
    const formation = pick(formationsFor(side, draft))
    if (!formation) return
    setAdding(null)
    setError('')
    let next = lineUpIn(players, formation, fieldWidth)
    let name = `${pick(NICKNAMES)} ${formation.name}`
    if (side === 'offense') {
      const concept = pick(conceptsFor(next).filter((option) => canCall({ ...draft, players: next }, option)))
      next = runConcept(next, concept, fieldWidth, isFlag(draft.format))
      name = `${pick(NICKNAMES)} ${concept.name}`
      const mover = pick(next.filter(({ group }) => group === 'WR'))
      if (concept.routes && mover && Math.random() < MOTION) {
        const moved = setMotion(mover, pick(['across', 'short'] as const), next, fieldWidth)
        const moving = next.map((player) => (player.id === mover.id ? moved : player))
        // Some receivers have to stay on the line.
        if (problemsIn({ ...draft, players: moving }).length === 0) next = moving
      }
    }
    dispatch({ type: 'setPlayers', players: next })
    if (!draft.name.trim() || draft.name === madeUp) {
      dispatch({ type: 'rename', name })
      setMadeUp(name)
    }
  }

  function refuse(reason: string) {
    playSound('catch')
    log('playNotSaved', { reason })
    setError(reason)
  }

  function save() {
    if (!draft.name.trim()) {
      nameInput.current?.focus()
      return refuse('Give the play a name first.')
    }
    if (players.length === 0) return refuse('Add at least one player first.')
    if (!onSave({ ...draft, name: draft.name.trim() }))
      return refuse("Your browser wouldn't save the play. Its storage may be full or turned off.")
    playSound('kick')
    log('playSaved', { play: draft.name.trim(), players: players.length })
    saved.current = true
    dropUnfinished(draft.id)
    onSaved(draft)
  }

  if (previewing) {
    return (
      <>
        <PageHeader
          start={
            <button
              type="button"
              className={ui.iconButton}
              aria-label="Back to editing"
              onClick={() => setPreviewing(undefined)}
            >
              <ArrowLeft aria-hidden />
            </button>
          }
          title={preview.name}
          subtitle={previewing === 'alone' ? 'Preview' : `Against ${previewing.opponent.id === preview.id ? 'your matchups' : previewing.opponent.name}`}
          info={<PlayInfo play={preview} />}
        />
        <main>
          <PlayViewer
            play={preview}
            matchup={previewing === 'alone' ? undefined : previewing.matchup}
            result={previewing === 'alone' ? undefined : previewing.text}
            showBothSides
            startsPlaying
          />
        </main>
      </>
    )
  }

  const first = players.find((player) => player.id === picked)
  const pairs = isMatching || selected ? pairsOf(players) : []
  const hint = running
    ? (live?.text ?? (shownRun?.outcome && describeOutcome(shownRun.outcome, preview.name, preview.name)) ?? (is3D ? 'Change anything and watch it here. Tap a player to follow.' : 'Change anything and watch it here. Tap the field to stop.'))
    : isMatching
    ? first
      ? `${first.label}: now tap who ${first.side === 'offense' ? 'to match with on defense' : 'to cover or who blocks them'}.`
      : said || (hasBothSides ? 'Drag from one player to another to match them up.' : 'Bring in the other team to start matching.')
    : adding
    ? `Tap the field to place a ${adding}.`
    : isOutlining
    ? `Trace around the area ${selected?.label} covers.`
    : isDrawing
      ? selected?.points.length
        ? 'Trace from the player to draw it over, or tap to add points.'
        : 'Trace the route from the player, or tap to add points.'
      : !selected
        ? players.length > 0
          ? 'Tap a player to give an assignment. Drag to move.'
          : 'Pick a formation, or let Surprise me draw one.'
        : tab === 'motion'
          ? selected.motion
            ? 'Drag the dashed ring to where the motion starts, or the player to where it ends.'
            : 'Pick a motion to start.'
          : tab === 'option' && !isOption
            ? 'Pick when to switch, then pick or draw the second route.'
            : selected.job === 'zone'
              ? 'Drag the bubble to move the zone, or draw your own shape.'
              : selected.points.length > 0
                ? 'Drag a diamond to curve the route, or a dot to move it.'
                : 'Pick an assignment, or drag the + to draw one.'

  return (
    <>
      <PageHeader
        start={
          <button type="button" className={ui.iconButton} aria-label="Close" onClick={onClose}>
            <X aria-hidden />
          </button>
        }
        title={
          <input
            ref={nameInput}
            className={styles.name}
            aria-label="Play name"
            placeholder="Name this play"
            maxLength={40}
            value={draft.name}
            onChange={(event) => {
              setError('')
              dispatch({ type: 'rename', name: event.target.value })
            }}
          />
        }
      >
        <button
          type="button"
          className={ui.button}
          aria-label="Watch it"
          disabled={players.length === 0}
          onClick={() => {
            setPreviewing(live ?? 'alone')
            setRunning(undefined)
          }}
        >
          <PlayIcon size={18} aria-hidden /> <span className={styles.wide}>Watch</span>
        </button>
        <button type="button" className={`${ui.button} ${ui.primary}`} data-sound="none" onClick={save}>
          Save
        </button>
      </PageHeader>

      <main className={styles.editor} data-studio data-tall={isTall || undefined} data-player={selected ? true : undefined}>
        <div ref={area} className={`${styles.canvas} ${fieldWidth < 45 ? styles.narrow : ''}`}>
          <Field
            view={view}
            fieldWidth={fieldWidth}
            firstDown={kind?.league.firstDown}
            hashes={kind?.hashes}
            className={styles.field}
            over={running && !is3D && <LiveRun play={preview} matchup={shownRun} />}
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
                quiet={isMatching || running !== undefined || (selected !== undefined && zone.playerId !== selectedId)}
              />
            ))}
            {players.map((player) => (
              <PlayerPaths
                key={player.id}
                player={{
                  ...player,
                  path: curvedPath(player.start, pointsOf(player)),
                  option: player.option && { ...player.option, path: curvedPath(player.start, player.option.points) },
                }}
                watch={isWatched(player)}
                runs={player.id === selectedId && isOption ? 'option' : undefined}
                quiet={isMatching || running !== undefined}
              />
            ))}
            {/* On a run there's nobody to look for. */}
            {!running && (preview.passTo || !preview.ballCarrier) && players.map(({ id, read, hot, start, points, pathType, carries }) =>
              (preview.passTo ? id === preview.passTo : read || hot) && points.length > 0 && pathType === 'route' && !carries
                ? <ReadBadge key={id} start={start} path={curvedPath(start, points)} number={read} hot={hot} target={id === preview.passTo} quiet={isMatching} />
                : null,
            )}
            {!running && pairs.flatMap(({ kind: pairKind, target, by }) =>
              by
                .filter((player) => isMatching || player.id === selectedId || target.id === selectedId)
                .map((player) => (
                  <MatchupLine
                    key={`${player.id} ${target.id}`}
                    from={player.start}
                    to={target.start}
                    kind={pairKind}
                    quiet={first !== undefined && first !== player && first !== target}
                  />
                )),
            )}
            {!running && isOnBall && balls.map(({ from, to, how }, i) => (
              <BallPath key={i} from={from.start} to={to.start} number={i + 1} isFake={how === 'fake'} />
            ))}
            {!running && draft.kick && kicker && <KickPath from={kicker.start} kick={draft.kick} quiet={isMatching || selected !== undefined} />}
            {isMatching && first && lead && <MatchupLine from={first.start} to={lead} kind="cover" isLoose />}
            {!running && shown && <Selection player={shown} />}
            {!isMatching && draft.notes?.map((note) => <FieldNote key={note.id} note={note} />)}
            {sketch && <polyline className={`${styles.sketch} ${isOutlining ? styles.outline : ''}`} points={sketch.map(toSvg).map(({ x, y }) => `${x},${y}`).join(' ')} />}
            {!running && handle && !sketch && <Handle at={handle} on={isDrawing} />}
            {!running && players.map((player) => (
              <PlayerMarker
                key={player.id}
                player={player}
                watch={!isMatching && isWatched(player)}
                picked={isMatching && player.id === picked}
                quiet={first !== undefined && player !== first && player.side === first.side}
              />
            ))}
            {!running && players.filter(({ id }) => flagged.has(id)).map(({ id, start }) => <RuleFlag key={id} at={start} quiet={isMatching} />)}
          </Field>
          {running && is3D && <LiveRun3D play={preview} matchup={shownRun} subject={selectedId ?? undefined} league={kind?.league} />}
          {running && (
            <button type="button" className={styles.dimension} aria-label={is3D ? 'View from overhead in 2D' : 'View in 3D'} onClick={() => setIs3D(!is3D)}>
              {is3D ? <MapIcon size={18} aria-hidden /> : <Box size={18} aria-hidden />}
              {is3D ? '2D' : '3D'}
            </button>
          )}
          {won.length > 0 && <Won key={won.join()} ids={won} />}
        </div>

        {isOurs && (
          <Scoreboard
            scores={scores}
            settled={settled}
            isOffense={draft.category === 'offense'}
            running={typeof running === 'object' ? running.id : undefined}
            onOpen={() => {
              deselect()
              openStep('test')
            }}
          />
        )}

        <div className={styles.bar}>
          <button
            type="button"
            className={`${ui.button} ${styles.run}`}
            aria-pressed={running !== undefined}
            data-sound={running ? undefined : 'whistle'}
            disabled={players.length === 0}
            onClick={() => setRunning(running ? undefined : 'mine')}
          >
            {running ? <Square size={16} fill="currentColor" aria-hidden /> : <PlayIcon size={17} fill="currentColor" aria-hidden />}
            {running ? 'Stop' : 'Run'}
          </button>
          <SpeedPicker className={running ? '' : styles.idle} />
          <div className={styles.group}>
            <button type="button" aria-label="Undo" disabled={past.length === 0} onClick={() => dispatch({ type: 'undo' })}>
              <Undo2 size={20} aria-hidden />
            </button>
            <button type="button" aria-label="Redo" disabled={future.length === 0} onClick={() => dispatch({ type: 'redo' })}>
              <Redo2 size={20} aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Flip the play"
              disabled={players.length === 0}
              onClick={() => dispatch({ type: 'flip' })}
            >
              <FlipVertical2 size={20} aria-hidden />
            </button>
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
          {/* 3D has its own cameras. */}
          {!(running && is3D) && <ZoomButtons isZoomed={isZoomed} canZoomIn={canZoomIn} zoomBy={zoomBy} className={styles.zoom} />}
        </div>

        <StepRail
          draft={draft}
          step={step}
          onStep={(next) => {
            deselect()
            openStep(next)
          }}
          isTall={isTall}
          onTall={setIsTall}
        />

        {/* One panel at a time: the selected player's, or the whole play's. */}
        {selected ? (
          <PlayerPanel
            key={selected.id}
            player={selected}
            draft={draft}
            play={preview}
            tab={tab}
            onTab={(next) => {
              setTab(next)
              setDrawing(false)
              setOutlining(false)
            }}
            drawing={drawing}
            onDraw={() => {
              setOutlining(false)
              setDrawing(!drawing)
            }}
            outlining={outlining}
            onOutline={() => {
              setDrawing(false)
              setOutlining(!outlining)
            }}
            onChange={(player, sameStep) => dispatch({ type: 'update', player, sameStep })}
            onChangeAll={(next) => dispatch({ type: 'setPlayers', players: next })}
            onHot={() => dispatch({ type: 'toggleHot' })}
            onCarries={() => dispatch({ type: 'toggleCarries' })}
            onMatch={() => {
              deselect()
              openStep('match')
            }}
            onDelete={() => dispatch({ type: 'removePlayer' })}
            onDone={deselect}
            onNext={select}
          />
        ) : (
          <PlayPanel
            draft={draft}
            play={preview}
            step={step}
            onStep={openStep}
            section={section}
            onSection={setSection}
            offer={
              unfinished && !changed ? (
                <div className={styles.offer} role="status">
                  <p>
                    <strong>{unfinished.name.trim() || 'A play with no name'}</strong>
                    You left this before saving it.
                  </p>
                  <button type="button" className={`${ui.button} ${ui.primary}`} onClick={onResume}>
                    Pick it up
                  </button>
                  <button type="button" className={ui.button} onClick={onForget}>
                    Throw it away
                  </button>
                </div>
              ) : null
            }
            side={side}
            onSide={(next) => {
              setSide(next)
              setAdding(null)
            }}
            match={
              <MatchPanel
                draft={draft}
                play={preview}
                picked={picked}
                onPick={pick}
                onChange={(next) => {
                  setPicked(undefined)
                  setSaid('')
                  dispatch({ type: 'setPlayers', players: next })
                }}
                onWatch={setPreviewing}
                onLineUp={() => openStep('line')}
              />
            }
            goal={isOurs && <NextGoal standings={standings} earned={earned} onOpen={() => openStep('test')} />}
            rules={<RulesPanel key={step === 'test' ? 'full' : 'short'} draft={draft} problems={problems} isFull={step === 'test'} onPlayers={(next) => dispatch({ type: 'setPlayers', players: next })} />}
            ideas={<Ideas judged={judged} isOffense={draft.category === 'offense'} onTry={(next) => {
              setIdea(next)
              dispatch({ type: 'setPlayers', players: next })
            }} />}
            challenges={<Challenges standings={standings} earned={earned} />}
            adding={adding}
            onAdd={setAdding}
            onLineUp={lineUp}
            onFormat={changeFormat}
            onConcept={(concept) =>
              dispatch({ type: 'setPlayers', players: runConcept(players, concept, fieldWidth, isFlag(draft.format)) })
            }
            onLineCall={(call) => dispatch({ type: 'setPlayers', players: runLineCall(players, call, fieldWidth) })}
            onPlayers={(next) => dispatch({ type: 'setPlayers', players: next })}
            notes={<NotesPanel notes={draft.notes ?? []} fieldWidth={fieldWidth} onChange={(notes, sameStep) => dispatch({ type: 'setNotes', notes, sameStep })} />}
            onGoodOn={(goodOn) => dispatch({ type: 'setGoodOn', goodOn })}
            onSurprise={surprise}
            running={running === 'mine' ? undefined : running?.id}
            onRun={(test) => setRunning(running === test.opponent ? undefined : test.opponent)}
            onSelect={select}
            onSpecial={lineUpSpecial}
            onKick={(kick) => dispatch({ type: 'setKick', kick })}
            onDrawZone={(player) => {
              select(player)
              setOutlining(true)
            }}
            onDescribe={(description) => dispatch({ type: 'describe', description })}
            onCategory={(category) => {
              setSide(category === 'defense' ? 'defense' : 'offense')
              setAdding(null)
              dispatch({ type: 'setCategory', category })
            }}
          />
        )}
      </main>
    </>
  )
}

// Everywhere the players go. A kick lands far behind them.
const spotsIn = (players: DraftPlayer[], kick?: Kick): Position[] => [
  ...players.flatMap(({ start, points, option }) => [start, ...points, ...(option?.points ?? [])]),
  ...(kick && kick.type !== 'field-goal' ? [kick.to] : []),
]

// A spot for the messages, in yards: across from the left sideline, then up from the line of
// scrimmage. Behind the line is below zero. Text, so the console shows it without a click.
const spotOf = ({ x, y }: Position) => `${x} across, ${y} from the line`

// Dragging sends a change for every move, so only the first one is worth a message.
function logEdit(action: EditorAction, { players }: Draft) {
  const changed = ({ label, job, pathType }: DraftPlayer) => log('playerChanged', { player: label, assignment: job ?? pathType })
  if (action.type === 'place') log('playerPlaced', { group: action.group })
  else if (action.type === 'select' && action.id) log('playerPicked', { player: players.find(({ id }) => id === action.id)?.label })
  else if (action.type === 'update' && !action.sameStep) changed(action.player)
  else if (action.type === 'setPlayers') {
    // A new route sends the whole team, even though only one player is different.
    const different = action.players.filter((player) => JSON.stringify(player) !== JSON.stringify(players.find(({ id }) => id === player.id)))
    if (different.length === 1 && action.players.length === players.length) changed(different[0])
    else log('playersChanged', { players: different.length })
  }
  else if (action.type === 'undo' || action.type === 'redo') log('undone', { step: action.type })
  else if (action.type === 'flip') log('flipped')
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

// A ring around the selected player, a dot on each point of the path, a diamond where it can
// bend, and a dot where motion starts.
function Selection({ player }: { player: DraftPlayer }) {
  const start = toSvg(player.start)
  const motion = player.motion && toSvg(player.motion)
  return (
    <>
      <circle className={styles.ring} cx={start.x} cy={start.y} r={1.4} />
      {motion && <circle className={styles.handle} data-motion-start cx={motion.x} cy={motion.y} r={0.5} />}
      {legsOf(player).map((leg) => {
        const { x, y } = toSvg(bendOf(player.start, player.points, leg))
        return <path key={`leg ${leg}`} className={`${styles.bend} ${player.points[leg].bend ? styles.bent : ''}`} data-bend={leg} d={`M${x} ${y - 0.55}l0.55 0.55l-0.55 0.55l-0.55 -0.55z`} />
      })}
      {player.points.map((point, index) => {
        const { x, y } = toSvg(point)
        return <circle key={index} className={styles.handle} cx={x} cy={y} r={0.4} />
      })}
    </>
  )
}
