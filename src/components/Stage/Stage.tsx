import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { jobOf, positionName } from '../../engine/jobs'
import type { Ball, Pass } from '../../engine/matchup'
import { SCHOOL_HASHES, formatOf } from '../../engine/league'
import { positionAt } from '../../engine/motion'
import type { Zone } from '../../engine/zones'
import { useLeague } from '../../store/league'
import type { League } from '../../types/league'
import type { Play, Player } from '../../types/play'
import { log } from '../../log'
import { findSky, keepSky } from '../../store/sky'
import { isSky, neighbor, type Shot, type SkyShot } from './camera'
import { createStage, type StageScene } from './createStage'
import styles from './Stage.module.css'

const SHOTS: { shot: Shot; name: string }[] = [
  { shot: 'above', name: 'Behind' },
  { shot: 'close', name: 'Close' },
  { shot: 'eyes', name: 'Eyes' },
  { shot: 'sideline', name: 'Side' },
]
const SKY_SHOTS: { shot: SkyShot; name: string }[] = [
  { shot: 'skycam', name: 'Skycam' },
  { shot: 'all-22', name: 'All-22' },
  { shot: 'birds-eye', name: 'Bird’s eye' },
]
const TAP = 10
const SWIPE = 50
// How close a tap on the map must be to answer a drill, in yards.
const MAP_REACH = 6
const NONE: Player[] = []
const NO_ZONES: Zone[] = []
const NOBODY = new Set<string>()

type StageProps = {
  play: Play
  ball?: Ball
  pass?: Pass
  // Seconds after the snap, kept by whoever runs the play.
  time: RefObject<number>
  // Who to start behind. Left out, it's the quarterback.
  subject?: string
  routes?: Player[]
  zones?: Zone[]
  watched?: Set<string>
  // Drills use taps to answer, and keep the camera where it is.
  onTap?: (player: Player) => void
  // Who can be tapped in a drill. A defender beside a receiver doesn't get in the way.
  targets?: Set<string>
  // Keeps the camera here, on the subject, and puts the controls away.
  fixed?: Shot
  // The kind of football, when it isn't the one in Settings.
  league?: League
  // For a small field with other controls around it. Where there's no height, one row of buttons.
  compact?: boolean
  // Only for looking at, behind something else: no map, and no words while it gets ready.
  isBackdrop?: boolean
  children?: ReactNode
}

// The play in 3D, from behind any player. Loaded only when someone asks for it.
export default function Stage({
  play, ball, pass, time, subject: first, routes = NONE, zones = NO_ZONES, watched = NOBODY, onTap, targets, fixed, league: ownLeague, compact = false, isBackdrop = false, children,
}: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const map = useRef<HTMLCanvasElement>(null)
  const scene = useRef<StageScene>(null)
  const press = useRef<{ x: number; y: number }>(null)
  // Fingers turning or pinching a view from the sky.
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const mine = useLeague((state) => state.league)
  const league = ownLeague ?? mine
  const { firstDown } = league
  const hash = formatOf(league)?.hashes ?? SCHOOL_HASHES
  const [hasFailed, setHasFailed] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const { players, fieldWidth = 53.3 } = play
  const [chosen, setChosen] = useState<string>()
  const [shot, setShot] = useState<Shot>('above')
  const quarterback = players.find(({ group, side }) => group === 'QB' && side === 'offense')
  const isThere = chosen === 'ball' || players.some(({ id }) => id === chosen)
  const subject = (isThere ? chosen : undefined) ?? first ?? quarterback?.id ?? players[0]?.id ?? 'ball'
  const following = players.find(({ id }) => id === subject)
  // The ball has no eyes to look through.
  const canTurn = !fixed && !onTap && isSky(shot)
  const view = fixed ?? (subject === 'ball' && shot === 'eyes' ? 'above' : shot)

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    let made: StageScene
    const began = performance.now()
    try {
      made = createStage(element, fieldWidth, firstDown, hash)
    } catch (error) {
      log('stageFailed', { reason: String(error) })
      setHasFailed(true)
      return
    }
    scene.current = made
    log('stageReady', { tookMs: Math.round(performance.now() - began) })
    const box = new ResizeObserver(() => made.resize(element.clientWidth, element.clientHeight))
    box.observe(element)
    let last = performance.now()
    let hasPicture = false
    let frame = requestAnimationFrame(function tick(now) {
      const isDrawn = made.render(time.current, Math.min(0.1, (now - last) / 1000))
      if (isDrawn !== hasPicture) setIsOpen((hasPicture = isDrawn))
      last = now
      frame = requestAnimationFrame(tick)
    })
    return () => {
      cancelAnimationFrame(frame)
      box.disconnect()
      scene.current = null
      made.dispose()
    }
  }, [fieldWidth, firstDown, hash, time])

  // The effect above makes the scene first, so these fill it in.
  useEffect(() => scene.current?.setPlay(play, ball, pass, watched), [play, ball, pass, watched, fieldWidth, firstDown, hash])
  useEffect(() => scene.current?.setMarks({ routes, zones }), [routes, zones, watched, fieldWidth, firstDown, hash])
  useEffect(() => {
    scene.current?.setLook({ shot: view, subject })
    if (canvas.current) scene.current?.resize(canvas.current.clientWidth, canvas.current.clientHeight)
  }, [view, subject, fieldWidth, firstDown, hash])

  // Scrolling moves a sky view closer. React can't stop the page from scrolling too.
  useEffect(() => {
    const element = canvas.current
    if (!element || !canTurn) return
    const zoom = (event: WheelEvent) => {
      event.preventDefault()
      scene.current?.turn(0, 0, Math.exp(event.deltaY * 0.001))
    }
    element.addEventListener('wheel', zoom, { passive: false })
    return () => element.removeEventListener('wheel', zoom)
  }, [canTurn])

  // The little map: everyone from overhead, so nobody gets lost.
  const box = useMemo(() => {
    const ys = players.flatMap(({ start, path }) => [start.y, ...path.map(({ y }) => y)])
    return { low: Math.min(-8, ...ys) - 1, high: Math.max(16, ...ys) + 1 }
  }, [players])
  useEffect(() => {
    const element = map.current
    const pen = element?.getContext('2d')
    if (!element || !pen) return
    const [width, height] = [element.width, element.height]
    const spot = ({ x, y }: { x: number; y: number }) => [(x / fieldWidth) * width, height - ((y - box.low) / (box.high - box.low)) * height]
    let drawn = NaN
    let frame = requestAnimationFrame(function tick() {
      frame = requestAnimationFrame(tick)
      if (drawn === time.current) return
      drawn = time.current
      pen.clearRect(0, 0, width, height)
      const [, line] = spot({ x: 0, y: 0 })
      pen.fillStyle = '#3aa0ff'
      pen.fillRect(0, line - 2, width, 4)
      // Targets go on top.
      for (const player of [...players].sort((a, b) => Number(targets?.has(a.id) ?? 0) - Number(targets?.has(b.id) ?? 0))) {
        const [x, y] = spot(positionAt(player, drawn))
        const isMain = player.id === subject
        const isTarget = targets?.has(player.id)
        pen.beginPath()
        pen.arc(x, y, isTarget ? 24 : isMain ? 18 : 10, 0, Math.PI * 2)
        pen.fillStyle = isMain ? '#ffd23f' : player.side === 'offense' ? '#ff8a33' : '#4fcbff'
        pen.fill()
        // Receivers out wide are often outside the 3D view, so here they have letters.
        if (isTarget) {
          pen.fillStyle = '#10161d'
          pen.font = "800 34px 'Saira Condensed', sans-serif"
          pen.textAlign = 'center'
          pen.textBaseline = 'middle'
          pen.fillText(player.label, x, y + 2)
        }
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [players, subject, fieldWidth, box, time, targets])

  function handleDown(event: PointerEvent<HTMLCanvasElement>) {
    const at = { x: event.clientX, y: event.clientY }
    if (canTurn) {
      event.currentTarget.setPointerCapture(event.pointerId)
      fingers.current.set(event.pointerId, at)
    }
    // A second finger is a pinch, not a tap.
    press.current = fingers.current.size > 1 ? null : at
  }

  function handleMove({ pointerId, clientX: x, clientY: y }: PointerEvent<HTMLCanvasElement>) {
    const was = fingers.current.get(pointerId)
    if (!was || !canTurn) return
    const other = [...fingers.current].find(([id]) => id !== pointerId)?.[1]
    if (other) scene.current?.turn(0, 0, Math.hypot(was.x - other.x, was.y - other.y) / Math.max(1, Math.hypot(x - other.x, y - other.y)))
    else scene.current?.turn((was.x - x) * 0.006, (was.y - y) * 0.005, 1)
    fingers.current.set(pointerId, { x, y })
  }

  function handleUp(event: PointerEvent<HTMLCanvasElement>) {
    const from = press.current
    press.current = null
    fingers.current.delete(event.pointerId)
    if (!from || fixed) return
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y]
    const { left, top } = event.currentTarget.getBoundingClientRect()
    if (Math.hypot(dx, dy) < TAP) {
      const player = scene.current?.pick(event.clientX - left, event.clientY - top, targets)
      if (player) (onTap ?? (({ id }) => setChosen(id)))(player)
    } else if (!onTap && !canTurn && Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1)
  }

  function step(by: 1 | -1) {
    const from = following?.id ?? quarterback?.id
    if (from) setChosen(neighbor(players, from, by, (player) => positionAt(player, time.current)))
  }

  function pickSky(next: SkyShot) {
    setShot(next)
    keepSky(next)
  }

  function handleMap(event: PointerEvent<HTMLCanvasElement>) {
    if (fixed) return
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - left) / width) * fieldWidth
    const y = box.high - ((event.clientY - top) / height) * (box.high - box.low)
    const away = (player: Player) => {
      const at = positionAt(player, time.current)
      return Math.hypot(at.x - x, at.y - y)
    }
    const near = players.filter(({ id }) => !targets || targets.has(id)).sort((a, b) => away(a) - away(b))[0]
    if (!near) return
    if (!onTap) setChosen(near.id)
    else if (away(near) < MAP_REACH) onTap(near)
  }

  if (hasFailed && isBackdrop) return null
  if (hasFailed) {
    return <p className={styles.failed}>This device can't show 3D. The overhead view still works.</p>
  }
  const teammates = players.filter(({ side }) => side === following?.side)
  return (
    <div className={`night ${styles.stage} ${compact ? styles.compact : ''} ${isBackdrop ? styles.backdrop : ''}`}>
      <canvas
        ref={canvas}
        className={`${styles.canvas} ${canTurn ? styles.turns : ''}`}
        role="img"
        aria-label={isSky(view) ? 'The play in 3D, from the sky' : following ? `The play in 3D, from behind the ${positionName(following, teammates).toLowerCase()}` : 'The play in 3D, following the ball'}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerCancel={(event) => {
          press.current = null
          fingers.current.delete(event.pointerId)
        }}
        onPointerUp={handleUp}
      />
      {!isOpen && !isBackdrop && <p className={styles.opening}>Opening the stadium…</p>}
      {!isBackdrop && (
        <canvas
          ref={map}
          className={`${styles.map} ${onTap ? styles.big : ''}`}
          width={528}
          height={300}
          aria-hidden="true"
          onPointerUp={handleMap}
        />
      )}
      {children}
      {!onTap && !fixed && (
        <div className={`${styles.bar} ${isSky(view) ? styles.up : ''}`}>
          {/* From the sky it follows the ball, so there's nobody to switch between. */}
          {isSky(view) ? (
            <div className={styles.shots} role="group" aria-label="Sky view">
              {compact && (
                <button type="button" className={styles.down} aria-label="Back to the ground" onClick={() => setShot('above')}>
                  <ChevronLeft size={20} aria-hidden />
                </button>
              )}
              {SKY_SHOTS.map(({ shot: option, name }) => (
                <button key={option} type="button" aria-pressed={view === option} onClick={() => pickSky(option)}>
                  {name}
                </button>
              ))}
            </div>
          ) : (
            <div className={styles.who}>
              <button type="button" aria-label="Player to the left" onClick={() => step(-1)}>
                <ChevronLeft size={22} aria-hidden />
              </button>
              <p aria-live="polite">
                <strong>{following ? positionName(following, teammates) : 'The ball'}</strong>
                <span>{following ? jobOf(following, play) : 'Follow it wherever it goes.'}</span>
              </p>
              <button type="button" aria-label="Player to the right" onClick={() => step(1)}>
                <ChevronRight size={22} aria-hidden />
              </button>
            </div>
          )}
          <div className={styles.shots} role="group" aria-label="Camera">
            {SHOTS.map(({ shot: option, name }) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                disabled={option === 'eyes' && subject === 'ball'}
                onClick={() => setShot(option)}
              >
                {name}
              </button>
            ))}
            <button type="button" aria-pressed={isSky(view)} onClick={() => setShot(isSky(view) ? view : findSky())}>
              Sky
            </button>
            <button type="button" aria-pressed={subject === 'ball'} onClick={() => setChosen(subject === 'ball' ? undefined : 'ball')}>
              Ball
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
