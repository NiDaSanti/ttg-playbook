import { Check, ChevronDown, ChevronRight, Dices } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Explain } from '../../components/Explain/Explain'
import ui from '../../components/ui/ui.module.css'
import { CATEGORIES } from '../../data/book'
import { formationsFor, type Formation } from '../../data/formations'
import { inOrder, needsJob, shortJob } from '../../engine/assignments'
import { conceptsFor, type Concept } from '../../engine/concepts'
import { toSvg } from '../../engine/coords'
import { GROUPS, countSide } from '../../engine/draft'
import type { Test } from '../../engine/gauntlet'
import { lineCallsFor, type LineCall } from '../../engine/lineCalls'
import { pairsOf } from '../../engine/matchmaking'
import { FORMATS, formatOf, type Format } from '../../engine/league'
import { positionName } from '../../engine/jobs'
import type { Draft, DraftPlayer } from '../../types/draft'
import type { Category, Group, Play, Side } from '../../types/play'
import { Badge } from './Badge'
import styles from './Panel.module.css'
import { TestPanel } from './TestPanel'

// Making a play, in order. Any step can be opened at any time.
export type Step = 'line' | 'assign' | 'match' | 'test'
const STEPS: { value: Step; name: string }[] = [
  { value: 'line', name: 'Line up' },
  { value: 'assign', name: 'Assign' },
  { value: 'match', name: 'Match up' },
  { value: 'test', name: 'Test it' },
]

type PlayPanelProps = {
  draft: Draft
  play: Play
  step: Step
  onStep: (step: Step) => void
  // Which team is being set up.
  side: Side
  onSide: (side: Side) => void
  // What the Match up step shows.
  match: ReactNode
  adding: Group | null
  onAdd: (group: Group | null) => void
  onLineUp: (formation: Formation) => void
  onFormat: (format: Format) => void
  onConcept: (concept: Concept) => void
  onLineCall: (call: LineCall) => void
  onSurprise: () => void
  onWatch: (test: Test) => void
  onSelect: (player: DraftPlayer) => void
  onDescribe: (description: string) => void
  onCategory: (category: Category) => void
}

// The whole play, a step at a time.
export function PlayPanel({
  draft, play, step, onStep, side, onSide, match, adding, onAdd, onLineUp, onFormat, onConcept, onLineCall, onSurprise, onWatch, onSelect, onDescribe, onCategory,
}: PlayPanelProps) {
  // Open on an empty field, since it comes first.
  const [isChoosing, setIsChoosing] = useState(draft.players.length === 0)
  const { players, teamSize } = draft
  const count = countSide(players, side)
  const formations = formationsFor(side, draft)
  const concepts = side === 'offense' ? conceptsFor(players) : []
  const lineCalls = lineCallsFor(players, side)
  const kind = formatOf({ playersPerSide: teamSize, fieldWidth: draft.fieldWidth, format: draft.format })
  const teammates = inOrder(play.players.filter((player) => player.side === side))
  const waiting = inOrder(players.filter((player) => player.side === side && needsJob(player)))

  const at = STEPS.findIndex(({ value }) => value === step)
  const next = STEPS[at + 1]
  const ours = players.filter((player) => player.side === (draft.category === 'defense' ? 'defense' : 'offense'))
  const done: Record<Step, boolean> = {
    line: ours.length >= teamSize,
    assign: ours.some(({ points, carries, job }) => points.length > 0 || carries || job),
    match: pairsOf(players).length > 0,
    test: false,
  }
  const sides = (
    <div className={styles.segments} role="group" aria-label="Side">
      {(['offense', 'defense'] as const).map((option) => (
        <button key={option} type="button" className={styles.side} aria-pressed={side === option} onClick={() => onSide(option)}>
          {option} {countSide(players, option)}
        </button>
      ))}
    </div>
  )

  return (
    <section className={styles.panel} aria-label="The play">
      <nav className={styles.steps} aria-label="Steps">
        {STEPS.map(({ value, name }, i) => (
          <button key={value} type="button" aria-current={step === value ? 'step' : undefined} onClick={() => onStep(value)}>
            <i data-done={done[value] || undefined} aria-hidden="true">
              {done[value] ? <Check size={13} strokeWidth={4} /> : i + 1}
            </i>
            {name}
          </button>
        ))}
      </nav>

      {/* Starts at the top on each step. */}
      <div key={step} className={styles.body}>
        {step === 'line' && (
          <>
        <div>
          <button type="button" className={styles.kind} aria-expanded={isChoosing} onClick={() => setIsChoosing(!isChoosing)}>
            <span>
              <strong>{kind?.name ?? `${teamSize}-player`}</strong>
              {teamSize} a side, {Math.round(draft.fieldWidth)} yards wide
            </span>
            <ChevronDown size={20} aria-hidden />
          </button>
          {isChoosing && (
            <div className={styles.kinds} role="group" aria-label="Kind of football">
              {FORMATS.map((format) => (
                <button key={format.id} type="button" className={styles.tile} aria-pressed={format.id === kind?.id} onClick={() => {
                    onFormat(format)
                    setIsChoosing(false)
                  }}>
                  <strong>{format.name}</strong>
                  {format.about}
                </button>
              ))}
            </div>
          )}
        </div>
        {formations.length > 0 && side === (draft.category === 'defense' ? 'defense' : 'offense') && draft.category !== 'special-teams' && (
          <button type="button" className={`${ui.button} ${ui.primary} ${styles.surprise}`} onClick={onSurprise}>
            <Dices size={22} aria-hidden /> Surprise me
          </button>
        )}
        {sides}
        {formations.length > 0 && (
          <div role="group" aria-label={`Line up the ${side}`}>
            <h2 className={styles.heading}>Formation</h2>
            <div className={styles.formations}>
              {formations.map((formation) => (
                <button key={formation.name} type="button" className={styles.formation} onClick={() => onLineUp(formation)}>
                  <FormationPicture formation={formation} />
                  {formation.name}
                </button>
              ))}
            </div>
          </div>
        )}
        {count < teamSize && (
          <div role="group" aria-label={`Add ${side}`}>
            <h2 className={styles.heading}>
              Add a player <span>{count} of {teamSize}</span>
            </h2>
            <div className={styles.positions}>
              {GROUPS[side].map((group) => (
                <button
                  key={group}
                  type="button"
                  className={ui.button}
                  aria-pressed={adding === group}
                  onClick={() => onAdd(adding === group ? null : group)}
                >
                  {group}
                </button>
              ))}
            </div>
          </div>
        )}
          </>
        )}

        {step === 'assign' && (
          <>
            {sides}
            {teammates.length > 0 && (
              <div>
                <h2 className={styles.heading}>
                  Assignments <span>{teammates.length - waiting.length} of {teammates.length} set</span>
                </h2>
                <div className={styles.progress} aria-hidden="true">
                  <i style={{ width: `${((teammates.length - waiting.length) / teammates.length) * 100}%` }} />
                </div>
                <div className={styles.board} role="group" aria-label="Assignments">
                  {teammates.map((player) => {
                    const drawn = players.find(({ id }) => id === player.id)
                    const job = shortJob(player, play)
                    return (
                      <button
                        key={player.id}
                        type="button"
                        className={styles.tile}
                        data-waiting={(drawn && needsJob(drawn)) || undefined}
                        aria-label={`${player.label} ${positionName(player, teammates)}: ${job}`}
                        onClick={() => drawn && onSelect(drawn)}
                      >
                        <Badge player={player} />
                        {job}
                      </button>
                    )
                  })}
                </div>
                {waiting.length > 0 && (
                  <button type="button" className={`${ui.button} ${ui.primary} ${styles.next}`} onClick={() => onSelect(waiting[0])}>
                    Set {waiting[0].label}’s assignment <ChevronRight size={18} aria-hidden />
                  </button>
                )}
              </div>
            )}
        {concepts.length > 0 && (
          <div role="group" aria-label="Whole plays">
            <h2 className={styles.heading}>
              Whole plays <span>A job for everyone</span>
            </h2>
            <div className={styles.kinds}>
              {concepts.map((concept) => (
                <button key={concept.name} type="button" className={styles.tile} onClick={() => onConcept(concept)}>
                  <strong>{concept.name}</strong>
                  {concept.about}
                </button>
              ))}
            </div>
          </div>
        )}
        {lineCalls.length > 0 && (
          <div role="group" aria-label="Line calls">
            <h2 className={styles.heading}>
              Line calls <span>One tap for the whole line</span>
            </h2>
            <div className={styles.kinds}>
              {lineCalls.map((call) => (
                <button key={call.name} type="button" className={styles.tile} onClick={() => onLineCall(call)}>
                  <strong>{call.name}</strong>
                  {call.about}
                </button>
              ))}
            </div>
          </div>
        )}
            {teammates.length === 0 && <p className={styles.about}>Nobody is lined up on {side} yet.</p>}
          </>
        )}

        {step === 'match' && match}

        {step === 'test' && (
          <>
            {draft.category !== 'special-teams' && <TestPanel draft={draft} play={play} onWatch={onWatch} />}
        {countSide(players, play.category === 'defense' ? 'defense' : 'offense') > 0 && play.category !== 'special-teams' && (
          <div>
            <h2 className={styles.heading}>
              How it works <span>Written from your drawing</span>
            </h2>
            <Explain play={play} />
          </div>
        )}
        <div className={styles.details}>
          <h2 className={styles.heading}>Details</h2>
          <textarea
            className={`${styles.input} ${styles.words}`}
            aria-label="Description"
            placeholder="What is this play, and why does it work?"
            rows={3}
            maxLength={240}
            value={draft.description}
            onChange={(event) => onDescribe(event.target.value)}
          />
          <div className={styles.segments} role="group" aria-label="Play type">
            {CATEGORIES.map(({ category, title }) => (
              <button key={category} type="button" aria-pressed={draft.category === category} onClick={() => onCategory(category)}>
                {title}
              </button>
            ))}
          </div>
        </div>
          </>
        )}

        {next && (
          <button type="button" className={`${ui.button} ${styles.next}`} disabled={players.length === 0} onClick={() => onStep(next.value)}>
            Next: {next.name} <ChevronRight size={18} aria-hidden />
          </button>
        )}
      </div>
    </section>
  )
}

// Where everyone stands, small enough for a button.
function FormationPicture({ formation: { players, side } }: { formation: Formation }) {
  const ys = players.map(({ start }) => toSvg(start).y)
  const [top, bottom] = [Math.min(...ys) - 2, Math.max(...ys) + 2]
  return (
    <svg viewBox={`2 ${(top + bottom) / 2 - 11} 49.3 22`} aria-hidden="true">
      <path className={styles.line} d="M0 25H54" />
      {players.map(({ start }, i) => {
        const { x, y } = toSvg(start)
        return side === 'offense' ? (
          <circle key={i} cx={x} cy={y} r={1} />
        ) : (
          <path key={i} className={styles.cross} d={`M${x - 0.9} ${y - 0.9}l1.8 1.8m0 -1.8l-1.8 1.8`} />
        )
      })}
    </svg>
  )
}
