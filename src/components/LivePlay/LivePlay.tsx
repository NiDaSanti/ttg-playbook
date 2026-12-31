import { Suspense, lazy, useEffect, useMemo, useRef } from 'react'
import { matchUp } from '../../engine/matchup'
import { playDuration } from '../../engine/motion'
import type { Play } from '../../types/play'

const Stage = lazy(() => import('../Stage/Stage'))
const still = window.matchMedia('(prefers-reduced-motion: reduce)')

// Seconds before the snap, and after the play is over.
const BEFORE = 1.6
const AFTER = 2.4

type LivePlayProps = { offense: Play; defense: Play; className?: string }

// A play running over and over in 3D. Only for looking at, so it can't be tapped.
export function LivePlay({ offense, defense, className }: LivePlayProps) {
  const time = useRef(0)
  const { play, ball, pass } = useMemo(() => matchUp(offense, defense), [offense, defense])

  useEffect(() => {
    // For anyone who's asked for less movement, it stays lined up.
    if (still.matches) return
    const end = playDuration(play)
    let clock = -BEFORE
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      clock += Math.min(0.1, (now - last) / 1000)
      last = now
      if (clock > end + AFTER) clock = -BEFORE
      time.current = Math.max(0, Math.min(end, clock))
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [play])

  return (
    <div className={className} aria-hidden="true" inert>
      <Suspense fallback={null}>
        <Stage play={play} ball={ball} pass={pass} time={time} fixed="skycam" isBackdrop />
      </Suspense>
    </div>
  )
}
