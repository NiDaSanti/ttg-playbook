import { Check, FlaskConical, Route, Swords, Users } from 'lucide-react'
import { useRef } from 'react'
import { taughtSide } from '../../engine/draft'
import { pairsOf } from '../../engine/matchmaking'
import type { Draft } from '../../types/draft'
import { STEPS, type Step } from './steps'
import styles from './StepRail.module.css'

const ICONS = { line: Users, assign: Route, match: Swords, test: FlaskConical }
// How far the handle is pulled, in pixels, to count as more than a tap.
const PULL = 12

type StepRailProps = {
  draft: Draft
  step: Step
  onStep: (step: Step) => void
  // On an upright tablet, the panel is a sheet that can be pulled up over the field.
  isTall: boolean
  onTall: (isTall: boolean) => void
}

// The four steps of making a play, always in view on a tablet.
export function StepRail({ draft, step, onStep, isTall, onTall }: StepRailProps) {
  const from = useRef<number>(null)
  const ours = draft.players.filter((player) => player.side === taughtSide(draft))
  const done: Record<Step, boolean> = {
    line: ours.length >= draft.teamSize,
    assign: ours.some(({ points, carries, job }) => points.length > 0 || carries || job),
    match: pairsOf(draft.players).length > 0,
    test: false,
  }
  return (
    <div className={styles.rail}>
      <button
        type="button"
        className={styles.grab}
        aria-label={isTall ? 'Show more of the field' : 'Show more choices'}
        aria-expanded={isTall}
        onPointerDown={(event) => {
          from.current = event.clientY
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerUp={(event) => {
          const pulled = event.clientY - (from.current ?? event.clientY)
          from.current = null
          if (Math.abs(pulled) >= PULL) onTall(pulled < 0)
          else onTall(!isTall)
        }}
        // A keyboard has no pointer to let go of.
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          onTall(!isTall)
        }}
      />
      <nav className={styles.steps} aria-label="Steps">
        {STEPS.map(({ value, name }, i) => {
          const Icon = ICONS[value]
          return (
            <button key={value} type="button" aria-current={step === value ? 'step' : undefined} onClick={() => onStep(value)}>
              <i data-done={done[value] || undefined} aria-hidden="true">
                {done[value] ? <Check size={13} strokeWidth={4} /> : i + 1}
              </i>
              <Icon className={styles.icon} size={23} strokeWidth={1.9} aria-hidden />
              {name}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
