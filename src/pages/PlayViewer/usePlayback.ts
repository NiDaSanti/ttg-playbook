import { useCallback, useEffect, useRef, useState } from 'react'
import { toTransform } from '../../engine/coords'
import { playDuration, positionAt } from '../../engine/motion'
import type { Play } from '../../types/play'

// One clock for the whole play. Markers and the progress bar move through
// refs, so React doesn't re-render on each frame.
export function usePlayback(play: Play) {
  const [isPlaying, setIsPlaying] = useState(false)
  const time = useRef(0)
  const markers = useRef(new Map<string, SVGGElement>())
  const progress = useRef<HTMLDivElement>(null)
  const duration = playDuration(play)

  const draw = useCallback(() => {
    for (const player of play.players) {
      markers.current
        .get(player.id)
        ?.setAttribute('transform', toTransform(positionAt(player, time.current)))
    }
    if (progress.current) {
      progress.current.style.transform = `scaleX(${duration > 0 ? time.current / duration : 0})`
    }
  }, [play, duration])

  useEffect(() => {
    if (!isPlaying) return
    let frame = 0
    let last: number | undefined

    function tick(now: number) {
      // Capped, so the play doesn't jump ahead after the tab was hidden.
      const elapsed = last === undefined ? 0 : Math.min(now - last, 100) / 1000
      last = now
      time.current = Math.min(duration, time.current + elapsed)
      draw()
      if (time.current < duration) frame = requestAnimationFrame(tick)
      else setIsPlaying(false)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [isPlaying, duration, draw])

  function toggle() {
    if (!isPlaying && time.current >= duration) time.current = 0
    setIsPlaying(!isPlaying)
  }

  // Back to the snap. A running play keeps running from there.
  function restart() {
    time.current = 0
    draw()
  }

  const registerMarker = useCallback((id: string, element: SVGGElement | null) => {
    if (element) markers.current.set(id, element)
    else markers.current.delete(id)
  }, [])

  return { isPlaying, toggle, restart, registerMarker, progress }
}
