import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { armPath, footAt, legPath, streakPath } from '../../components/PlayerMarker/limbs'
import { clamp, ramp } from '../../engine/blend'
import { toSvg, toTransform } from '../../engine/coords'
import { facingAt, turnToward } from '../../engine/facing'
import { ROUND, glideAt } from '../../engine/glide'
import { holdAt, techniquesOf } from '../../engine/line'
import { playDuration, playStart, positionAt } from '../../engine/motion'
import type { Ball, Pass } from '../../engine/matchup'
import { log } from '../../log'
import { cuesOf } from '../../sound/cues'
import { playSound, startCrowd } from '../../sound/player'
import { useSound } from '../../store/sound'
import type { Play } from '../../types/play'

// Where something was, on the drawing, and when.
type Was = { time: number; x: number; y: number }

type Body = {
  element: SVGGElement
  body: Element | null
  streak: Element | null
  outline: Element | null
  legs: Element[]
  feet: Element[]
  arms: Element[]
  angle: number
  // Degrees a second he's turning.
  turning: number
  // Steps taken so far. Counted by the ground he covers, so feet don't slide.
  steps: number
  // How fast he's going, and which way he leans, a moment late.
  pace: number
  lean: { x: number; y: number }
  past: Was[]
}

// How strongly he turns the way he's going, and how quickly he leans into it.
const TURN = 15
const LEAN = 11
// Seconds a streak reaches back, behind a player and behind the ball.
const STREAK = 0.45
const BALL_STREAK = 0.2
// Seconds for the ring to spread when someone gets the ball.
const PULSE = 0.5
// Seconds to slow down once the play is over.
const REST = ROUND * 2.5
// Faster than this, in yards per second, and the ball is in the air. It points where it's going.
const THROWN = 12
const SIDES = [-1, 1] as const

// Remembers where it was for `long` seconds. Jumping around in the play starts over.
function remember(past: Was[], now: Was, long: number) {
  const last = past.at(-1)
  if (last && (now.time < last.time || now.time - last.time > 0.25)) past.length = 0
  if (last?.time === now.time) past.pop()
  past.push(now)
  while (past[0].time < now.time - long) past.shift()
}

// Every time the ball is in the air: when it leaves, when it lands, and how high it gets.
function flightsOf(ball: Ball, begin: number, end: number) {
  const flights: { from: number; to: number; high: number }[] = []
  const step = 0.02
  let from: number | undefined
  let before = positionAt(ball, begin)
  let long = 0
  for (let time = begin + step; time <= end + step; time += step) {
    const at = positionAt(ball, Math.min(time, end))
    const away = Math.hypot(at.x - before.x, at.y - before.y)
    before = at
    if (away / step > THROWN && time <= end) {
      from ??= time - step
      long += away
    } else if (from !== undefined) {
      if (long > 1.5) flights.push({ from, to: time - step, high: clamp(long * 0.045, 0.2, 1) })
      from = undefined
      long = 0
    }
  }
  return flights
}

// One clock for the whole play. Markers and the timeline move through refs,
// so React doesn't re-render on each frame. `until` ends it early.
// `speed` is 1 for real life, and can change while it runs. `pass` is only for the sound, and
// a play that runs over and over does without the crowd.
export function usePlayback(
  play: Play,
  ball?: Ball,
  startsPlaying = false,
  { until = Infinity, speed = 1, pass, hasCrowd = true, onEnd }: { until?: number; speed?: number; pass?: Pass; hasCrowd?: boolean; onEnd?: () => void } = {},
) {
  const [isPlaying, setIsPlaying] = useState(startsPlaying)
  // Before the snap, if anyone goes in motion.
  const begin = playStart(play)
  const time = useRef(begin)
  const markers = useRef(new Map<string, Body>())
  const ballMarker = useRef<SVGGElement>(null)
  const ballAngle = useRef(0)
  const ballPast = useRef<Was[]>([])
  // The few frames after the play is over, while everyone slows down.
  const resting = useRef(0)
  const progress = useRef<HTMLDivElement>(null)
  const slider = useRef<HTMLInputElement>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const duration = Math.min(until, playDuration(play))
  const finish = useEffectEvent(() => {
    log('playbackEnded', { play: play.name, seconds: Number(duration.toFixed(2)) })
    setIsPlaying(false)
    onEnd?.()
  })

  const announce = useEffectEvent(() => log('playbackStarted', { play: play.name, speed }))
  useEffect(() => {
    if (isPlaying) announce()
  }, [isPlaying])

  const isSoundOn = useSound((state) => state.isOn)
  const cues = useMemo(() => (isPlaying && isSoundOn ? cuesOf(play, ball, pass, until) : []), [isPlaying, isSoundOn, play, ball, pass, until])
  const heard = useRef<Pass>(undefined)
  // Everything from one moment up to the next. Dragging the timeline doesn't come through here.
  const sound = useEffectEvent((from: number, to: number) => {
    // A throw picked in a drill starts a frame before we hear about it.
    const isNew = pass !== undefined && heard.current !== pass
    heard.current = pass
    for (const { time: at, name, options, isCrowd } of cues) {
      const isDue = (at >= from && at < to) || (at === duration && to >= duration)
      const isLate = isNew && name === 'throw' && at < from && at > from - 0.1
      if ((!isDue && !isLate) || (isCrowd && !hasCrowd)) continue
      const long = options?.long
      playSound(name, { ...options, speed, long: long && long / speed, wait: (options?.wait ?? 0) / speed })
    }
  })
  useEffect(() => {
    if (isPlaying && isSoundOn && hasCrowd) return startCrowd()
  }, [isPlaying, isSoundOn, hasCrowd])

  const techniques = useMemo(() => techniquesOf(play, false), [play])
  const flights = useMemo(() => (ball ? flightsOf(ball, begin, duration) : []), [ball, begin, duration])

  // While it plays, bodies turn over a few frames. Otherwise they face the right way at once.
  // `elapsed` is how many seconds of the play went by since the last frame, and `past` how
  // long it's been over.
  const draw = useCallback((elapsed = 0, past = 0) => {
    const isRunning = elapsed > 0
    const now = time.current
    const late = now + past
    const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    for (const player of play.players) {
      const marker = markers.current.get(player.id)
      if (!marker) continue
      const at = glideAt(player, late, duration)
      const next = glideAt(player, late + 0.04, duration)
      const [vx, vy] = [(next.x - at.x) / 0.04, (next.y - at.y) / 0.04]
      const { grip, push, angle: toFight, swim, stance } = holdAt(player, play.players, now, techniques.get(player.id))
      marker.element.setAttribute('transform', toTransform({ x: at.x + push.x, y: at.y + push.y }))
      const speed = Math.hypot(vx, vy)
      const { angle } = facingAt(player, now)
      // Two men locked up face each other.
      const want = grip > 0.3 ? toFight : angle
      if (isRunning) {
        // Turns like something with weight: slow to start, and no overshoot.
        const fade = Math.exp(-TURN * elapsed)
        const goal = turnToward(marker.angle, want, 1)
        const off = marker.angle - goal
        const push = (marker.turning + TURN * off) * elapsed
        marker.turning = (marker.turning - TURN * push) * fade
        marker.angle = goal + (off + push) * fade
        marker.steps += Math.max(speed / (0.5 + 0.19 * speed), grip * 4.4) * elapsed
      } else {
        marker.angle = turnToward(marker.angle, want, 1)
        marker.turning = 0
      }
      const share = isRunning ? 1 - Math.exp(-LEAN * elapsed) : 1
      marker.pace += (speed - marker.pace) * share
      marker.lean.x += (vx * 0.032 - marker.lean.x) * share
      marker.lean.y += (vy * 0.032 - marker.lean.y) * share
      // Feet keep driving in a block, even when nobody is getting anywhere.
      const pace = Math.max(Math.min(1, marker.pace / 6), grip * 0.45)
      const swing = Math.sin(Math.PI * marker.steps)
      // Running, the head gets out in front of the feet, and the shoulders swing.
      marker.body?.setAttribute(
        'transform',
        `translate(${(-marker.lean.x).toFixed(3)} ${marker.lean.y.toFixed(3)}) rotate(${(marker.angle + swing * pace * 11).toFixed(1)})`,
      )
      // One hand on the ground in a stance. Running, arms swing against the legs.
      const arms = SIDES.map((side, i) => armPath(side, { swing: i ? swing : -swing, pace, grip, stance: i ? stance : 0, swim: i ? swim : 0 }))
      const legs = SIDES.map((side, i) => legPath(side, { swing: i ? -swing : swing, pace }))
      marker.arms.forEach((arm, i) => arm.setAttribute('d', arms[i]))
      marker.legs.forEach((leg, i) => leg.setAttribute('d', legs[i]))
      marker.outline?.setAttribute('d', [...legs, ...arms].join(''))
      marker.feet.forEach((foot, i) => foot.setAttribute('cy', footAt({ swing: i ? -swing : swing, pace }).toFixed(2)))
      const spot = toSvg({ x: at.x + push.x, y: at.y + push.y })
      remember(marker.past, { time: late, ...spot }, STREAK)
      const strength = isCalm ? 0 : ramp(marker.pace, 2.5, 6) * 0.62
      marker.streak?.setAttribute('d', strength > 0 ? streakPath(marker.past.map(({ x, y }) => ({ x: x - spot.x, y: y - spot.y })), 0.8) : '')
      marker.streak?.setAttribute('style', `opacity:${strength.toFixed(2)}`)
    }
    if (ball) {
      const [at, next] = [glideAt(ball, late, duration), glideAt(ball, late + 0.04, duration)]
      const [from, to] = [toSvg(at), toSvg(next)]
      const isFlying = Math.hypot(to.x - from.x, to.y - from.y) / 0.04 > THROWN
      const want = isFlying ? (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI : 0
      ballAngle.current = turnToward(ballAngle.current, want, isRunning ? 1 - Math.exp(-18 * elapsed) : 1)
      const marker = ballMarker.current
      const flight = flights.find(({ from, to }) => late > from && late < to)
      const share = flight ? (late - flight.from) / (flight.to - flight.from) : 0
      // Up and down again. Higher is bigger, and farther from its shadow.
      const height = flight ? 4 * share * (1 - share) * flight.high : 0
      const spin = `rotate(${ballAngle.current.toFixed(1)})`
      marker?.setAttribute('transform', toTransform(at))
      marker?.querySelector('[data-leather]')?.setAttribute('transform', `translate(0 ${(-height * 0.9).toFixed(2)}) ${spin} scale(${(1 + height * 0.85).toFixed(3)})`)
      marker?.querySelector('[data-shadow]')?.setAttribute('transform', `translate(${(0.14 + height * 0.7).toFixed(2)} ${(0.2 + height * 1.2).toFixed(2)}) ${spin}`)
      remember(ballPast.current, { time: late, x: from.x, y: from.y - height * 0.9 }, BALL_STREAK)
      const streak = marker?.querySelector('[data-streak]')
      const isStreaking = flight !== undefined && !isCalm
      streak?.setAttribute('d', isStreaking ? streakPath(ballPast.current.map(({ x, y }) => ({ x: x - from.x, y: y - from.y })), 0.34) : '')
      streak?.setAttribute('style', `opacity:${isStreaking ? 0.75 : 0}`)
      const landed = flights.find(({ to }) => late >= to && late < to + PULSE)
      const age = landed && !isCalm ? (late - landed.to) / PULSE : 0
      const ring = marker?.querySelector('[data-pulse]')
      ring?.setAttribute('r', (0.8 + 2.6 * (1 - (1 - age) ** 3)).toFixed(2))
      // Fades out as the play stops too, so a paused ring is never left behind.
      ring?.setAttribute('style', `opacity:${age > 0 ? ((1 - age) ** 1.5 * (1 - past / REST)).toFixed(2) : 0}`)
    }
    if (progress.current) {
      progress.current.style.transform = `scaleX(${duration > begin ? Math.max(0, (time.current - begin) / (duration - begin)) : 0})`
    }
    if (slider.current) slider.current.value = String(time.current)
    if (clock.current) clock.current.textContent = time.current.toFixed(1).replace('-', '−')
  }, [play, ball, begin, duration, techniques, flights])

  // A play can start with someone away from his spot, and a new play starts over there.
  const shown = useRef(play)
  useLayoutEffect(() => {
    if (shown.current !== play) {
      shown.current = play
      time.current = Math.max(begin, Math.min(time.current, duration))
    }
    draw()
  }, [play, begin, duration, draw])

  // Only where their paths end. A drill that stops early freezes them on purpose.
  const canRest = duration > 0 && duration === playDuration(play)
  useEffect(() => () => cancelAnimationFrame(resting.current), [play])
  useEffect(() => {
    if (!isPlaying) return
    cancelAnimationFrame(resting.current)
    let frame = 0
    let last: number | undefined

    function tick(now: number) {
      // Capped, so the play doesn't jump ahead after the tab was hidden.
      const elapsed = last === undefined ? 0 : (Math.min(now - last, 100) / 1000) * speed
      last = now
      const from = time.current
      time.current = Math.min(duration, from + elapsed)
      if (elapsed > 0) sound(from, time.current)
      draw(elapsed)
      if (time.current < duration) frame = requestAnimationFrame(tick)
      else {
        if (canRest) resting.current = requestAnimationFrame((then) => rest(then, now, 0))
        finish()
      }
    }

    function rest(now: number, before: number, was: number) {
      const elapsed = (Math.min(now - before, 100) / 1000) * speed
      const past = was + elapsed
      // Started again, or moved somewhere else.
      if (time.current < duration) return
      draw(elapsed, Math.min(past, REST))
      if (past < REST) resting.current = requestAnimationFrame((then) => rest(then, now, past))
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [isPlaying, speed, duration, draw, canRest])

  function toggle() {
    if (!isPlaying && time.current >= duration) time.current = begin
    setIsPlaying(!isPlaying)
  }

  // Back to the beginning. A running play keeps running from there.
  function restart() {
    cancelAnimationFrame(resting.current)
    time.current = begin
    draw()
  }

  // Dragging the timeline holds the play wherever the finger is.
  function seek(to: number) {
    cancelAnimationFrame(resting.current)
    setIsPlaying(false)
    time.current = to
    draw()
  }

  const registerMarker = useCallback((id: string, element: SVGGElement | null) => {
    if (element) {
      const body = element.querySelector('[data-body]')
      const angle = Number(/rotate\((-?[\d.]+)/.exec(body?.getAttribute('transform') ?? '')?.[1] ?? 0)
      markers.current.set(id, {
        element, body, angle, streak: element.querySelector('[data-streak]'), outline: element.querySelector('[data-outline]'), legs: [...element.querySelectorAll('[data-leg]')],
        feet: [...element.querySelectorAll('[data-foot]')], arms: [...element.querySelectorAll('[data-arm]')],
        // Not everyone on the same foot.
        turning: 0, steps: markers.current.size * 0.37, pace: 0, lean: { x: 0, y: 0 }, past: [],
      })
    } else markers.current.delete(id)
  }, [])

  return {
    time,
    isPlaying,
    begin,
    duration,
    toggle,
    // From the beginning, running.
    replay: () => {
      time.current = begin
      draw()
      setIsPlaying(true)
    },
    restart,
    seek,
    registerMarker,
    ballMarker,
    progress,
    slider,
    clock,
  }
}
