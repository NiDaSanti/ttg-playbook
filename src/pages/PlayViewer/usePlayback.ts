import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { toTransform } from '../../engine/coords'
import { facingAt, turnToward } from '../../engine/facing'
import { playDuration, playStart, positionAt } from '../../engine/motion'
import type { Ball } from '../../engine/matchup'
import type { Play } from '../../types/play'

type Body = { element: SVGGElement; body: Element | null; angle: number; feet: Element[] }

// The share of a turn made each frame.
const TURN = 0.2
// How quickly feet go back and forth, and how far, in yards.
const STRIDE = 17
const REACH = 0.62

// One clock for the whole play. Markers and the timeline move through refs,
// so React doesn't re-render on each frame. `until` ends it early.
export function usePlayback(
  play: Play,
  ball?: Ball,
  startsPlaying = false,
  { until = Infinity, onEnd }: { until?: number; onEnd?: () => void } = {},
) {
  const [isPlaying, setIsPlaying] = useState(startsPlaying)
  const [isSlow, setIsSlow] = useState(false)
  // Before the snap, if anyone goes in motion.
  const begin = playStart(play)
  const time = useRef(begin)
  const markers = useRef(new Map<string, Body>())
  const ballMarker = useRef<SVGGElement>(null)
  const progress = useRef<HTMLDivElement>(null)
  const slider = useRef<HTMLInputElement>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const duration = Math.min(until, playDuration(play))
  const finish = useEffectEvent(() => {
    setIsPlaying(false)
    onEnd?.()
  })

  // While it plays, bodies turn over a few frames. Otherwise they face the right way at once.
  const draw = useCallback((isRunning = false) => {
    for (const player of play.players) {
      const marker = markers.current.get(player.id)
      if (!marker) continue
      marker.element.setAttribute('transform', toTransform(positionAt(player, time.current)))
      const { angle, speed } = facingAt(player, time.current)
      marker.angle = turnToward(marker.angle, angle, isRunning ? TURN : 1)
      marker.body?.setAttribute('transform', `rotate(${marker.angle.toFixed(1)})`)
      const step = Math.sin(time.current * STRIDE) * Math.min(1, speed / 6) * REACH
      marker.feet.forEach((foot, i) => foot.setAttribute('cy', (0.12 + (i ? step : -step)).toFixed(2)))
    }
    if (ball) {
      ballMarker.current?.setAttribute('transform', toTransform(positionAt(ball, time.current)))
    }
    if (progress.current) {
      progress.current.style.transform = `scaleX(${duration > begin ? Math.max(0, (time.current - begin) / (duration - begin)) : 0})`
    }
    if (slider.current) slider.current.value = String(time.current)
    if (clock.current) clock.current.textContent = time.current.toFixed(1).replace('-', '−')
  }, [play, ball, begin, duration])

  // A play can start with someone away from his spot, and a new play starts over there.
  const shown = useRef(play)
  useLayoutEffect(() => {
    if (shown.current !== play) {
      shown.current = play
      time.current = Math.max(begin, Math.min(time.current, duration))
    }
    draw()
  }, [play, begin, duration, draw])

  useEffect(() => {
    if (!isPlaying) return
    let frame = 0
    let last: number | undefined

    function tick(now: number) {
      // Capped, so the play doesn't jump ahead after the tab was hidden.
      const elapsed = last === undefined ? 0 : (Math.min(now - last, 100) / 1000) * (isSlow ? 0.5 : 1)
      last = now
      time.current = Math.min(duration, time.current + elapsed)
      draw(true)
      if (time.current < duration) frame = requestAnimationFrame(tick)
      else finish()
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [isPlaying, isSlow, duration, draw])

  function toggle() {
    if (!isPlaying && time.current >= duration) time.current = begin
    setIsPlaying(!isPlaying)
  }

  // Back to the beginning. A running play keeps running from there.
  function restart() {
    time.current = begin
    draw()
  }

  // Dragging the timeline holds the play wherever the finger is.
  function seek(to: number) {
    setIsPlaying(false)
    time.current = to
    draw()
  }

  const registerMarker = useCallback((id: string, element: SVGGElement | null) => {
    if (element) {
      const body = element.querySelector('[data-body]')
      const angle = Number(/rotate\((-?[\d.]+)/.exec(body?.getAttribute('transform') ?? '')?.[1] ?? 0)
      markers.current.set(id, { element, body, angle, feet: [...element.querySelectorAll('[data-foot]')] })
    } else markers.current.delete(id)
  }, [])

  return {
    time,
    isPlaying,
    isSlow,
    begin,
    duration,
    toggle,
    toggleSlow: () => setIsSlow(!isSlow),
    restart,
    seek,
    registerMarker,
    ballMarker,
    progress,
    slider,
    clock,
  }
}
