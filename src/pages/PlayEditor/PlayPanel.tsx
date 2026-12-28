import { ChevronDown, ChevronRight, Dices } from 'lucide-react'
import { useState } from 'react'
import { Explain } from '../../components/Explain/Explain'
import ui from '../../components/ui/ui.module.css'
import { CATEGORIES } from '../../data/book'
import { formationsFor, type Formation } from '../../data/formations'
import { conceptsFor, type Concept } from '../../engine/concepts'
import { toSvg } from '../../engine/coords'
import { GROUPS, countSide } from '../../engine/draft'
import type { Test } from '../../engine/gauntlet'
import { lineCallsFor, type LineCall } from '../../engine/lineCalls'
import { FORMATS, formatOf, type Format } from '../../engine/league'
import { jobOf, positionName } from '../../engine/jobs'
import type { Draft, DraftPlayer } from '../../types/draft'
import type { Category, Group, Play, Side } from '../../types/play'
import styles from './Panel.module.css'
import { TestPanel } from './TestPanel'

type PlayPanelProps = {
  draft: Draft
  play: Play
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

// The whole play: line up a side, then see what everyone's doing.
export function PlayPanel({
  draft, play, adding, onAdd, onLineUp, onFormat, onConcept, onLineCall, onSurprise, onWatch, onSelect, onDescribe, onCategory,
}: PlayPanelProps) {
  const [side, setSide] = useState<Side>(draft.category === 'defense' ? 'defense' : 'offense')
  const [isTesting, setIsTesting] = useState(false)
  // Open on an empty field, since it comes first.
  const [isChoosing, setIsChoosing] = useState(draft.players.length === 0)
  const { players, teamSize } = draft
  const count = countSide(players, side)
  const formations = formationsFor(side, draft)
  const concepts = side === 'offense' ? conceptsFor(players) : []
  const lineCalls = lineCallsFor(players, side)
  const kind = formatOf({ playersPerSide: teamSize, fieldWidth: draft.fieldWidth, format: draft.format })
  // The people with the ball first, the line last. Left to right within a position.
  const order: Group[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB']
  const teammates = play.players
    .filter((player) => player.side === side)
    .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.start.x - b.start.x)

  return (
    <section className={styles.panel} aria-label="The play">
      <div className={styles.tabs} role="group" aria-label="Side">
        {(['offense', 'defense'] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={!isTesting && side === option}
            onClick={() => {
              setIsTesting(false)
              setSide(option)
              onAdd(null)
            }}
          >
            {option} <span>{countSide(players, option)}</span>
          </button>
        ))}
        {draft.category !== 'special-teams' && (
          <button
            type="button"
            aria-pressed={isTesting}
            onClick={() => {
              setIsTesting(true)
              onAdd(null)
            }}
          >
            Test it
          </button>
        )}
      </div>

      {isTesting ? (
        <TestPanel draft={draft} play={play} onWatch={onWatch} />
      ) : (
      <div className={styles.body}>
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

        {teammates.length > 0 && (
          <div>
            <h2 className={styles.heading}>Assignments</h2>
            <ul className={styles.roster}>
              {teammates.map((player) => {
                const drawn = players.find(({ id }) => id === player.id)
                return (
                  <li key={player.id}>
                    <button type="button" onClick={() => drawn && onSelect(drawn)}>
                      <span className={`${styles.badge} ${side === 'defense' ? styles.defender : ''}`}>{player.label}</span>
                      <span className={styles.job}>
                        <strong>{positionName(player, teammates)}</strong>
                        {jobOf(player, play)}
                      </span>
                      <ChevronRight size={18} aria-hidden />
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {teammates.length > 0 && side === play.category && (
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
      </div>
      )}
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
