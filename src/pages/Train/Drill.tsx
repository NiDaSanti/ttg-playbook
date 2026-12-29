import { Box, Map as MapIcon, X } from 'lucide-react'
import { Suspense, lazy, useMemo, useState, type PointerEvent } from 'react'
import { BallMarker } from '../../components/BallMarker/BallMarker'
import { Field } from '../../components/Field/Field'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { SoundButton } from '../../components/SoundButton/SoundButton'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { nearestMarker } from '../../components/PlayerMarker/nearestMarker'
import { PlayerPaths } from '../../components/PlayerPaths/PlayerPaths'
import { ZoneBubble } from '../../components/ZoneBubble/ZoneBubble'
import ui from '../../components/ui/ui.module.css'
import { viewAround } from '../../engine/coords'
import { CHOICES, judgeChoice, judgeLate, judgeThrow, type Rep, type Verdict } from '../../engine/drill'
import { positionName } from '../../engine/jobs'
import { playStart } from '../../engine/motion'
import type { Pass } from '../../engine/matchup'
import { zonesOf } from '../../engine/zones'
import { log } from '../../log'
import { useReps } from '../../store/reps'
import type { Player } from '../../types/play'
import { newId } from '../../utils/newId'
import { usePlayback } from '../PlayViewer/usePlayback'
import styles from './Drill.module.css'
import type { Answered } from './DrillSummary'
import { DRILLS, REPS } from './drills'

const Stage = lazy(() => import('../../components/Stage/Stage'))

// Seconds shown after the catch.
const AFTER = 0.6
// Fingers are less exact while everyone's moving.
const REACH = 44

type DrillProps = {
  first: Rep
  next: (last: Rep) => Rep
  onFinish: (answers: Answered[]) => void
  onClose: () => void
}

// Look, snap, decide. `flight` is while a throw is in the air, before we say if it was right.
export function Drill({ first, next, onFinish, onClose }: DrillProps) {
  const [rep, setRep] = useState(first)
  const [phase, setPhase] = useState<'ready' | 'live' | 'flight' | 'done'>('ready')
  const [answers, setAnswers] = useState<Answered[]>([])
  const [answer, setAnswer] = useState<string>()
  // The throw being shown: theirs, or the best one on the replay.
  const [pass, setPass] = useState<Pass>()
  const [is3D, setIs3D] = useState(true)
  const [isUnsaved, setIsUnsaved] = useState(false)
  const add = useReps((state) => state.add)

  const { kind, offense, defense, play, viewer, rehearsal } = rep
  const { title, prompt } = DRILLS[kind]
  const isDone = phase === 'done'
  // Not the speed from the rest of the app. Reps are timed, so they start at real speed.
  const [isSlow, setIsSlow] = useState(false)
  const ball = useMemo(() => (rehearsal ? rehearsal.ballFor(pass) : rep.ball), [rehearsal, rep, pass])
  const until = !rehearsal ? Infinity : pass ? pass.arrives + AFTER : rep.limit
  const { time, begin, isPlaying, toggle, restart, seek, registerMarker, ballMarker, progress } = usePlayback(
    play,
    ball,
    false,
    {
      until,
      speed: isSlow ? 0.5 : 1,
      pass: pass ?? rep.pass,
      onEnd: () => {
        if (phase === 'live') settle(judgeLate(rep))
        else if (phase === 'flight') setPhase('done')
      },
    },
  )

  const receivers = useMemo(
    () => (rehearsal ? [...rehearsal.receivers].sort((a, b) => a.start.x - b.start.x) : []),
    [rehearsal],
  )
  const targets = useMemo(() => new Set(receivers.map(({ id }) => id)), [receivers])
  // A linebacker can't see the play drawn on the grass, and nobody is told the coverage first.
  const routes = useMemo(
    () => (kind === 'run-pass' && !isDone ? [] : offense.players.filter(({ side }) => side === 'offense')),
    [kind, isDone, offense],
  )
  const zones = useMemo(() => (isDone ? zonesOf(play) : []), [isDone, play])
  const view = useMemo(
    () => viewAround(play.players.flatMap(({ start, path, motion }) => [start, ...path, ...(motion ? [motion] : [])]), play.fieldWidth),
    [play],
  )

  function settle(verdict: Verdict, seconds?: number) {
    const result = {
      id: newId('rep'),
      kind,
      offenseId: offense.id,
      offenseName: offense.name,
      defenseId: defense.id,
      defenseName: defense.name,
      isRight: verdict.isRight,
      seconds,
      at: new Date().toISOString(),
    }
    log('repAnswered', { drill: kind, play: offense.name, against: defense.name, isRight: verdict.isRight, seconds })
    setIsUnsaved(!add(result))
    setAnswers([...answers, { rep, verdict, result }])
    setPhase(verdict.pass ? 'flight' : 'done')
  }

  function decide(value: string) {
    if (phase !== 'live') return
    // Motion is a clue too, so a call can come before the snap. A throw can't.
    if (rehearsal && time.current < 0) return
    const now = Math.max(0, time.current)
    const verdict = rehearsal ? judgeThrow(rehearsal, value, now) : judgeChoice(rep, value, now)
    if (!verdict) return
    setAnswer(value)
    setPass(verdict.pass ?? pass)
    settle(verdict, now)
  }

  function snap() {
    setPhase('live')
    toggle()
  }

  function goOn() {
    if (answers.length >= REPS) return onFinish(answers)
    const following = next(rep)
    seek(playStart(following.play))
    setRep(following)
    setPhase('ready')
    setAnswer(undefined)
    setPass(undefined)
  }

  // After a miss, the replay shows the throw that was there.
  function replay() {
    if (verdict?.instead) setPass(verdict.instead)
    restart()
    if (!isPlaying) toggle()
  }

  function handleTap(event: PointerEvent<HTMLDivElement>) {
    const player = nearestMarker(event.currentTarget, receivers, event.clientX, event.clientY, REACH)
    if (player) decide(player.id)
  }

  const teammates = play.players.filter(({ side }) => side === viewer.side)
  const verdict = isDone ? answers.at(-1)?.verdict : undefined
  // The dots wait for the ball to get there too.
  const shown = phase === 'flight' ? answers.slice(0, -1) : answers
  const count = phase === 'ready' || phase === 'live' ? answers.length + 1 : answers.length
  const known = kind === 'run-pass' ? defense.name : offense.name
  // Marked green after a miss.
  const best = rehearsal ? verdict?.instead?.receiver.id : rep.answer
  const choices: { value: string; name: string; label?: string }[] =
    CHOICES[kind] ?? receivers.map((player) => ({ value: player.id, name: player.label, label: `Throw to ${positionName(player, teammates)}, ${player.label}` }))

  function look(value: string) {
    if (!isDone) return value === answer ? styles.chosen : ''
    if (value === best || (value === answer && verdict?.isRight)) return styles.right
    return value === answer ? styles.wrong : ''
  }

  function renderMarker(player: Player) {
    return (
      <PlayerMarker
        key={player.id}
        player={player}
        picked={player.id === viewer.id}
        ref={(element) => registerMarker(player.id, element)}
      />
    )
  }

  return (
    <>
      <PageHeader
        start={
          <button type="button" className={ui.iconButton} aria-label="Stop practicing" onClick={onClose}>
            <X aria-hidden />
          </button>
        }
        title={title}
        subtitle={isDone ? `${offense.name} vs ${defense.name}` : `You’re the ${positionName(viewer, teammates).toLowerCase()} in ${known}`}
      >
        <SoundButton />
      </PageHeader>
      <main className={`night ${styles.drill}`}>
        <div className={styles.field}>
          {is3D && (
            <div className={styles.stage}>
              <Suspense fallback={<p className={styles.loading}>Opening the stadium…</p>}>
                <Stage
                  play={play}
                  ball={ball}
                  pass={rehearsal ? pass : rep.pass}
                  time={time}
                  subject={viewer.id}
                  routes={routes}
                  zones={zones}
                  targets={targets}
                  onTap={({ id }) => decide(id)}
                />
              </Suspense>
            </div>
          )}
          {/* Kept while 3D is on, so it's in step when they switch. */}
          <div className={styles.overhead} inert={is3D} onPointerUp={handleTap}>
            <Field view={view} fieldWidth={play.fieldWidth}>
              {zones.map((zone) => (
                <ZoneBubble key={zone.playerId} zone={zone} />
              ))}
              {routes.map((player) => (
                <PlayerPaths key={player.id} player={player} />
              ))}
              {/* New markers for each rep, so everyone starts back in place. */}
              <g key={answers.length - (phase === 'ready' || phase === 'live' ? 0 : 1)}>
                {play.players.map(renderMarker)}
                {ball && <BallMarker ref={ballMarker} start={ball.start} />}
              </g>
            </Field>
          </div>
          <button type="button" className={`${ui.button} ${styles.dimension}`} onClick={() => setIs3D(!is3D)}>
            {is3D ? <MapIcon size={18} aria-hidden /> : <Box size={18} aria-hidden />}
            {is3D ? 'Overhead' : '3D'}
          </button>
        </div>

        <div className={styles.dock}>
          <div className={styles.clock} aria-hidden="true">
            <div ref={progress} />
          </div>
          <div className={styles.top}>
            <p className={styles.count}>
              Rep {count} of {REPS}
            </p>
            <ol className={styles.dots} role="img" aria-label={`${shown.filter((one) => one.verdict.isRight).length} of ${shown.length} right`}>
              {Array.from({ length: REPS }, (_, i) => (
                <li key={i} className={shown[i] ? (shown[i].verdict.isRight ? styles.hit : styles.miss) : ''} />
              ))}
            </ol>
            {isDone ? (
              <button type="button" className={styles.small} onClick={replay}>
                {verdict?.instead ? 'See the best throw' : 'Watch again'}
              </button>
            ) : (
              <button type="button" className={styles.small} aria-label="Half speed" aria-pressed={isSlow} onClick={() => setIsSlow(!isSlow)}>
                ½ speed
              </button>
            )}
          </div>
          <div className={styles.say}>
            <p role="status">
              {verdict ? (
                <>
                  <strong className={verdict.isRight ? styles.good : styles.bad}>{verdict.title}</strong>
                  {verdict.text}
                  {isUnsaved && ' Your browser wouldn’t save this rep.'}
                </>
              ) : phase === 'ready' ? (
                prompt
              ) : (
                <strong>{phase === 'flight' ? 'It’s in the air' : rehearsal ? 'Who’s open?' : 'What is it?'}</strong>
              )}
            </p>
            {phase === 'ready' && (
              <button type="button" className={`${ui.button} ${ui.primary} ${styles.go}`} onClick={snap}>
                {begin < 0 ? 'Motion' : 'Snap'}
              </button>
            )}
            {isDone && (
              <button type="button" className={`${ui.button} ${ui.primary} ${styles.go}`} onClick={goOn}>
                {answers.length >= REPS ? 'Results' : 'Next'}
              </button>
            )}
          </div>
          {/* Always in the same place, so a thumb can wait over one. */}
          <div className={styles.choices} role="group" aria-label="Your call">
            {choices.map(({ value, name, label }) => (
              <button
                key={value}
                type="button"
                className={look(value)}
                aria-label={label}
                aria-pressed={value === answer}
                disabled={phase !== 'live'}
                onClick={() => decide(value)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </main>
    </>
  )
}
