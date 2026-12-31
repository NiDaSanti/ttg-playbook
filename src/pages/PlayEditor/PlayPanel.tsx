import { ChevronDown, ChevronRight, Dices, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Explain } from '../../components/Explain/Explain'
import ui from '../../components/ui/ui.module.css'
import { CATEGORIES } from '../../data/book'
import { formationsFor, type Formation } from '../../data/formations'
import { specialsFor, type Special } from '../../data/specials'
import { inOrder, needsJob, shortJob } from '../../engine/assignments'
import { conceptsFor, type Concept } from '../../engine/concepts'
import { coverageCalled, coveragesFor, isSent, pressuresFor, runCoverage, runPressure } from '../../engine/coverages'
import { DEPTHS, depthOf, setDepth, toggleWing, wingOn } from '../../engine/backfield'
import { FIELD_WIDTH, toSvg } from '../../engine/coords'
import { GROUPS, countSide, taughtSide } from '../../engine/draft'
import type { Test } from '../../engine/gauntlet'
import { formationFits, lineUpMine, toFormation } from '../../engine/library'
import { lineCallsFor, type LineCall } from '../../engine/lineCalls'
import { FORMATS, formatOf, type Format } from '../../engine/league'
import { positionName } from '../../engine/jobs'
import { fakersFor } from '../../engine/playAction'
import { describeOutcome, runSpecial } from '../../engine/matchup'
import { canBlitz, canCall, startLegal } from '../../engine/rules'
import type { MyFormation } from '../../types/library'
import type { Draft, DraftPlayer } from '../../types/draft'
import { newId } from '../../utils/newId'
import { situationSchema, type Category, type Group, type Kick, type Play, type Side, type Situation } from '../../types/play'
import { situationNames } from '../../engine/facts'
import { useLibrary } from '../../store/library'
import { Badge } from './Badge'
import styles from './Panel.module.css'
import { ActionPanel } from './ActionPanel'
import { BallPanel } from './BallPanel'
import { KickPanel } from './KickPanel'
import { SaveAs } from './SaveAs'
import { STEPS, type Step } from './steps'
import { TestPanel } from './TestPanel'
import { ZonesPanel } from './ZonesPanel'

// The Assign step has a lot in it, so one part shows at a time.
export type Section = 'players' | 'kick' | 'order' | 'action' | 'plays' | 'zones' | 'coverages' | 'blitzes' | 'line' | 'notes'

type PlayPanelProps = {
  draft: Draft
  play: Play
  step: Step
  onStep: (step: Step) => void
  section: Section
  onSection: (section: Section) => void
  // Work from before, to pick up again.
  offer: ReactNode
  // Which team is being set up.
  side: Side
  onSide: (side: Side) => void
  // What the Match up step shows.
  match: ReactNode
  // The next challenge, for the Assign step, and all of them for Test it.
  goal: ReactNode
  challenges: ReactNode
  // What a referee would flag.
  rules: ReactNode
  // Changes that would score better.
  ideas: ReactNode
  adding: Group | null
  onAdd: (group: Group | null) => void
  onLineUp: (formation: Formation) => void
  onFormat: (format: Format) => void
  onConcept: (concept: Concept) => void
  onLineCall: (call: LineCall) => void
  // Everyone at once, for a coverage, a blitz or a saved formation.
  onPlayers: (players: DraftPlayer[]) => void
  notes: ReactNode
  onGoodOn: (goodOn: Situation[]) => void
  onSurprise: () => void
  // The test running on the field.
  running?: string
  onRun: (test: Test) => void
  onSelect: (player: DraftPlayer) => void
  onDescribe: (description: string) => void
  onCategory: (category: Category) => void
  onSpecial: (special: Special) => void
  onKick: (kick: Kick) => void
  onDrawZone: (player: DraftPlayer) => void
}

// The whole play, a step at a time.
export function PlayPanel({
  draft, play, step, onStep, section, onSection, offer, side, onSide, match, goal, challenges, rules, ideas, adding, onAdd, onLineUp, onFormat, onConcept, onLineCall, onPlayers, notes, onGoodOn, onSurprise, running, onRun, onSelect, onDescribe, onCategory, onSpecial, onKick, onDrawZone,
}: PlayPanelProps) {
  // Open on an empty field, since it comes first.
  const [isChoosing, setIsChoosing] = useState(draft.players.length === 0)
  const { players, teamSize } = draft
  const count = countSide(players, side)
  const formations = formationsFor(side, draft)
  const isSpecial = draft.category === 'special-teams'
  const specials = isSpecial ? specialsFor(draft) : []
  const concepts = side === 'offense' && !isSpecial ? conceptsFor(players).filter((concept) => canCall(draft, concept)) : []
  const called = coverageCalled(players, draft.fieldWidth)
  const coverages = side === 'defense' && !isSpecial ? coveragesFor(players, draft.fieldWidth) : []
  const pressures = side === 'defense' && !isSpecial && canBlitz(draft) ? pressuresFor(players, draft.fieldWidth) : []
  const library = useLibrary()
  const mine = library.formations.filter((formation) => formationFits(formation, side, draft))
  const lineCalls = isSpecial ? [] : lineCallsFor(players, side)
  const kind = formatOf({ playersPerSide: teamSize, fieldWidth: draft.fieldWidth, format: draft.format })
  const downs = situationNames(kind?.league.firstDown ?? 10)
  const depth = side === 'offense' ? depthOf(players) : undefined
  const teammates = inOrder(play.players.filter((player) => player.side === side))
  const waiting = inOrder(players.filter((player) => player.side === side && needsJob(player)))

  const sections: { value: Section; name: string }[] =
    teammates.length === 0 ? [] : [
      { value: 'players' as const, name: 'Players' },
      ...(draft.kick ? [{ value: 'kick' as const, name: 'Kick' }] : []),
      ...(side === 'offense' && !draft.kick ? [{ value: 'order' as const, name: 'Ball' }] : []),
      ...(side === 'offense' && !isSpecial && fakersFor(players).length > 0 ? [{ value: 'action' as const, name: 'Play action' }] : []),
      ...(concepts.length > 0 ? [{ value: 'plays' as const, name: 'Plays' }] : []),
      ...(side === 'defense' && !draft.kick ? [{ value: 'zones' as const, name: 'Zones' }] : []),
      ...(coverages.length > 0 ? [{ value: 'coverages' as const, name: 'Coverages' }] : []),
      ...(pressures.length > 1 ? [{ value: 'blitzes' as const, name: 'Blitzes' }] : []),
      ...(lineCalls.length > 0 ? [{ value: 'line' as const, name: 'Line' }] : []),
      { value: 'notes' as const, name: 'Notes' },
    ]
  // The other side may not have the one that was open.
  const open = sections.some(({ value }) => value === section) ? section : 'players'
  const special = isSpecial && step === 'test' ? runSpecial(play)?.outcome : undefined
  const at = STEPS.findIndex(({ value }) => value === step)
  const next = STEPS[at + 1]
  // Above the built-in ones, once there are some.
  const saved = (mine.length > 0 || count > 0) && (
          <div role="group" aria-label="My formations">
            <h2 className={styles.heading}>
              My formations <span>{mine.length > 0 ? 'Saved on this device' : 'Save one to use it again'}</span>
            </h2>
            {mine.length > 0 && (
              <div className={`${styles.formations} ${styles.mine}`}>
                {mine.map((formation) => (
                  <div key={formation.id}>
                    <button type="button" className={styles.formation} onClick={() => onPlayers(lineUpMine(players, formation, draft.fieldWidth))}>
                      <FormationPicture formation={centered(formation)} />
                      {formation.name}
                    </button>
                    <button
                      type="button"
                      className={styles.remove}
                      aria-label={`Delete ${formation.name}`}
                      onClick={() => window.confirm(`Delete the "${formation.name}" formation?`) && library.removeFormation(formation.id)}
                    >
                      <X size={16} aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {count > 0 && (
              <SaveAs
                label="Save this formation"
                suggestion={`My ${side} ${mine.length + 1}`}
                onSave={(name) => library.saveFormation(toFormation(players, side, draft, newId('formation'), name))}
              />
            )}
          </div>
        )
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
      {/* Starts at the top on each step. */}
      <div key={`${step} ${step === 'assign' ? open : ''}`} className={styles.body}>
        {offer}
        {rules}
        {step === 'line' && (
          <>
        <div>
        <h2 className={styles.heading}>This play is for</h2>
        <div className={`${styles.segments} ${styles.types}`} role="group" aria-label="Play type">
          {CATEGORIES.map(({ category, title }) => (
            <button key={category} type="button" aria-pressed={draft.category === category} onClick={() => onCategory(category)}>
              {title}
            </button>
          ))}
        </div>
        </div>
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
        {isSpecial && specials.length === 0 && <p className={styles.about}>There’s no kicking in {kind?.name ?? 'this kind of football'}. Pick another kind above.</p>}
        {(['Kickoff', 'Punt', 'Field goal'] as const).map((group) => {
          const options = specials.filter((special) => special.group === group)
          return options.length > 0 && (
            <div key={group} role="group" aria-label={group}>
              <h2 className={styles.heading}>{group}</h2>
              <div className={styles.kinds}>
                {options.map((special) => (
                  <button key={special.name} type="button" className={styles.tile} aria-pressed={draft.name === special.name && players.length > 0} onClick={() => onSpecial(special)}>
                    <strong>{special.name}</strong>
                    {special.about}
                  </button>
                ))}
              </div>
            </div>
          )
        })}
        {(!isSpecial || players.length > 0) && (
          <div>
            <h2 className={styles.heading}>
              Now lining up <span>{countSide(players, side)} of {teamSize}</span>
            </h2>
            {sides}
          </div>
        )}
        {depth && !isSpecial && (
          <div className={styles.adjust} role="group" aria-label="Backfield">
            <div>
              <h2 className={styles.heading}>Backfield</h2>
              <div className={styles.segments}>
                {DEPTHS.map(({ depth: option, name }) => (
                  <button key={option} type="button" aria-pressed={depth === option} onClick={() => onPlayers(setDepth(players, option, draft.fieldWidth))}>
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <h2 className={styles.heading}>Wing <span>Just off the end of the line</span></h2>
              <div className={styles.segments}>
                {(['left', 'right'] as const).map((end) => {
                  const wing = wingOn(players, end)
                  return (
                    <button key={end} type="button" className={styles.side} aria-pressed={wing !== undefined} onClick={() => onPlayers(toggleWing(players, end, draft.fieldWidth))}>
                      {end}{wing ? `: ${wing.label}` : ''}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
        {mine.length > 0 && !isSpecial && saved}
        {formations.length > 0 && !isSpecial && (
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
        {mine.length === 0 && !isSpecial && saved}
        {count < teamSize && (!isSpecial || players.length > 0) && (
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
            {goal}
            {sides}
            {sections.length > 0 && (
              <div className={styles.sections} role="group" aria-label="What to assign">
                {sections.map(({ value, name }) => (
                  <button key={value} type="button" aria-pressed={open === value} onClick={() => onSection(value)}>
                    {name}
                  </button>
                ))}
              </div>
            )}
            {open === 'players' && teammates.length > 0 && (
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
            {open === 'order' && <BallPanel players={players} play={play} teamSize={teamSize} fieldWidth={draft.fieldWidth} onPlayers={onPlayers} onSelect={onSelect} />}
            {open === 'kick' && draft.kick && <KickPanel players={players} kick={draft.kick} play={play} fieldWidth={draft.fieldWidth} onKick={onKick} />}
            {open === 'action' && <ActionPanel players={players} fieldWidth={draft.fieldWidth} onPlayers={onPlayers} />}
            {open === 'zones' && <ZonesPanel players={players} play={play} fieldWidth={draft.fieldWidth} onPlayers={onPlayers} onDraw={onDrawZone} />}
            {open === 'notes' && notes}
        {open === 'plays' && concepts.length > 0 && (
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
        {open === 'coverages' && coverages.length > 0 && (
          <div role="group" aria-label="Coverages">
            <h2 className={styles.heading}>
              Coverages <span>{called ? `In ${called.name}` : 'Who goes deep'}</span>
            </h2>
            <div className={styles.kinds}>
              {coverages.map((call) => (
                <button key={call.name} type="button" className={styles.tile} aria-pressed={call === called} onClick={() => onPlayers(runCoverage(players, call, draft.fieldWidth))}>
                  <strong>{call.name}</strong>
                  {call.about}
                </button>
              ))}
            </div>
          </div>
        )}
        {open === 'blitzes' && pressures.length > 1 && (
          <div role="group" aria-label="Blitzes">
            <h2 className={styles.heading}>
              Blitzes <span>Who else rushes</span>
            </h2>
            <div className={styles.kinds}>
              {pressures.map((call) => (
                <button key={call.name} type="button" className={styles.tile} aria-pressed={isSent(players, call)} onClick={() => onPlayers(startLegal(draft, runPressure(players, call, draft.fieldWidth)))}>
                  <strong>{call.name}</strong>
                  {call.about}
                </button>
              ))}
            </div>
          </div>
        )}
        {open === 'line' && lineCalls.length > 0 && (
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
            {draft.category !== 'special-teams' && <TestPanel draft={draft} play={play} running={running} onRun={onRun} ideas={ideas} />}
            {challenges}
            {special && (
              <p className={styles.result} role="status">
                <strong>What happens</strong>
                {describeOutcome(special, play.name, play.name)}
              </p>
            )}
        {countSide(players, taughtSide(play)) > 0 && (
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
          {draft.category !== 'special-teams' && (
            <div>
              <h3 className={styles.heading}>
                When to call it <span>Game Day uses this</span>
              </h3>
              <div className={`${styles.segments} ${styles.wrap}`} role="group" aria-label="When to call it">
                {situationSchema.options.map((when) => {
                  const chosen = draft.goodOn ?? []
                  const isOn = chosen.includes(when)
                  return (
                    <button key={when} type="button" aria-pressed={isOn} onClick={() => onGoodOn(isOn ? chosen.filter((other) => other !== when) : [...chosen, when])}>
                      {downs[when]}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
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

// The picture shows a full field, so a narrow one goes in the middle of it.
const centered = (formation: MyFormation): Pick<Formation, 'players' | 'side'> => ({
  side: formation.side,
  players: formation.players.map((player) => ({ ...player, start: { x: player.start.x + (FIELD_WIDTH - formation.fieldWidth) / 2, y: player.start.y } })),
})

// Where everyone stands, small enough for a button.
function FormationPicture({ formation: { players, side } }: { formation: Pick<Formation, 'players' | 'side'> }) {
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
