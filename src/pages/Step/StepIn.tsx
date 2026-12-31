import { UserRound } from 'lucide-react'
import { Suspense, lazy, useMemo, useState, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { BallMarker } from '../../components/BallMarker/BallMarker'
import { Field } from '../../components/Field/Field'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayerMarker } from '../../components/PlayerMarker/PlayerMarker'
import { nearestMarker } from '../../components/PlayerMarker/nearestMarker'
import { PlayerPaths } from '../../components/PlayerPaths/PlayerPaths'
import { SpeedPicker } from '../../components/SpeedPicker/SpeedPicker'
import ui from '../../components/ui/ui.module.css'
import type { Sent } from '../../data/sendLink'
import { inOrder } from '../../engine/assignments'
import { viewAround } from '../../engine/coords'
import { taughtSide } from '../../engine/draft'
import { jobOf, positionName } from '../../engine/jobs'
import { formatOf } from '../../engine/league'
import { withLineWork } from '../../engine/line'
import { isRun, matchUp, runSpecial } from '../../engine/matchup'
import { questionsFor } from '../../engine/quiz'
import { findMySpot, keepMySpot } from '../../store/mySpot'
import { useSpeed } from '../../store/speed'
import { usePlayback } from '../PlayViewer/usePlayback'
import styles from './Step.module.css'

const Stage = lazy(() => import('../../components/Stage/Stage'))

const VIEWS = [
  { value: 'eyes', name: 'Eyes' },
  { value: 'above', name: 'Behind' },
  { value: 'overhead', name: 'Overhead' },
] as const

// One play, for a player: pick who you are, run it through your own eyes, and answer a
// question about your job.
export function StepIn({ sent: { play: drawn, opponent, league } }: { sent: Sent }) {
  const [phase, setPhase] = useState<'pick' | 'ready' | 'run' | 'ask' | 'done'>('pick')
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('eyes')
  const matchup = useMemo(() => (opponent ? matchUp(drawn, opponent) : drawn.category === 'special-teams' ? runSpecial(drawn) : undefined), [drawn, opponent])
  const play = useMemo(() => matchup?.play ?? withLineWork(drawn, isRun(drawn)), [matchup, drawn])
  const side = taughtSide(drawn)
  const team = useMemo(() => inOrder(drawn.players.filter((player) => player.side === side)), [drawn, side])
  const [me, setMe] = useState(() => findMySpot(team) ?? team.find(({ id }) => id === (drawn.passTo ?? drawn.hotReceiver) || id === drawn.ballCarrier) ?? team[0])
  const [answer, setAnswer] = useState<string>()
  const [runs, setRuns] = useState(0)

  const questions = useMemo(() => questionsFor(me, drawn), [me, drawn])
  // Another one each time through, when there's more than one thing to know.
  const question = questions.length > 0 ? questions[Math.max(0, runs - 1) % questions.length] : undefined
  const speed = useSpeed((state) => state.speed)
  const isPicking = phase === 'pick'
  const is3D = !isPicking && view !== 'overhead'
  const { time, isPlaying, toggle, restart, registerMarker, ballMarker } = usePlayback(play, matchup?.ball, false, {
    speed,
    isCovered: is3D,
    onEnd: () => phase === 'run' && setPhase(question ? 'ask' : 'done'),
  })

  const isRight = answer === question?.answer
  // The route on the grass would give the answer away.
  const routes = useMemo(() => (phase === 'ask' ? [] : [me]), [phase, me])
  const whole = useMemo(
    () => viewAround(play.players.flatMap(({ start, path, motion }) => [start, ...path, ...(motion ? [motion] : [])]), play.fieldWidth),
    [play],
  )

  function stepIn() {
    keepMySpot(me)
    setRuns(0)
    setPhase('ready')
  }

  function run() {
    setAnswer(undefined)
    setRuns(runs + 1)
    setPhase('run')
    restart()
    if (!isPlaying) toggle()
  }

  function pickAgain() {
    if (isPlaying) toggle()
    restart()
    setAnswer(undefined)
    setPhase('pick')
  }

  function handleTap(event: PointerEvent<HTMLDivElement>) {
    if (!isPicking) return
    const near = nearestMarker(event.currentTarget, team, event.clientX, event.clientY)
    if (near) setMe(near)
  }

  function look(choice: string) {
    if (phase !== 'done') return ''
    return choice === question?.answer ? styles.right : choice === answer ? styles.wrong : ''
  }

  const name = positionName(me, team)
  const job = jobOf(me, drawn)

  return (
    <>
      <PageHeader
        title={drawn.name}
        subtitle={isPicking ? 'Your coach sent you this play' : `You’re ${me.label}, ${name.toLowerCase()}${opponent ? `, against ${opponent.name}` : ''}`}
      >
        {!isPicking && (
          <button type="button" className={ui.iconButton} aria-label="Change position" onClick={pickAgain}>
            <UserRound size={20} aria-hidden />
          </button>
        )}
      </PageHeader>
      <main className={`night ${styles.step}`} data-studio>
        <div className={styles.field}>
          {is3D && (
            <div className={styles.stage}>
              <Suspense fallback={<p className={styles.loading}>Opening the stadium…</p>}>
                <Stage play={play} ball={matchup?.ball} pass={matchup?.pass} time={time} subject={me.id} routes={routes} fixed={view} league={league} />
              </Suspense>
            </div>
          )}
          {/* Kept while 3D is on, so it's in step when they switch. */}
          <div className={styles.overhead} inert={is3D} style={is3D ? { visibility: 'hidden' } : undefined} onPointerUp={handleTap}>
            <Field
              view={whole}
              fieldWidth={play.fieldWidth}
              firstDown={league?.firstDown}
              hashes={league && formatOf(league)?.hashes}
              over={
                <>
                  {play.players.map((player) => (
                    <PlayerMarker
                      key={player.id}
                      player={player}
                      picked={player.id === me.id}
                      ref={(element) => {
                        registerMarker(player.id, element)
                        return () => registerMarker(player.id, null)
                      }}
                    />
                  ))}
                  {matchup?.ball && <BallMarker ref={ballMarker} start={matchup.ball.start} />}
                </>
              }
            >
              {isPicking && team.filter(({ id }) => id !== me.id).map((player) => <PlayerPaths key={player.id} player={player} quiet />)}
              {routes.map((player) => (
                <PlayerPaths key={player.id} player={player} watch />
              ))}
            </Field>
          </div>
          {!isPicking && (
            <div className={styles.views}>
              <div className={styles.shots} role="group" aria-label="View">
                {VIEWS.map(({ value, name: viewName }) => (
                  <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}>
                    {viewName}
                  </button>
                ))}
              </div>
              <SpeedPicker className={styles.speed} />
            </div>
          )}
        </div>

        <div className={styles.dock}>
          {isPicking ? (
            <>
              <h2 className={styles.ask}>Who are you?</h2>
              <div className={styles.spots} role="group" aria-label="Your position">
                {team.map((player) => (
                  <button key={player.id} type="button" aria-pressed={player.id === me.id} onClick={() => setMe(player)}>
                    <strong>{player.label}</strong>
                    {positionName(player, team)}
                  </button>
                ))}
              </div>
              <button type="button" className={`${ui.button} ${ui.primary} ${styles.go}`} onClick={stepIn}>
                Step in
              </button>
            </>
          ) : phase === 'ready' || phase === 'run' ? (
            <>
              <p className={styles.job}>
                <strong>Your job</strong>
                {job}
              </p>
              <button type="button" data-sound="whistle" className={`${ui.button} ${ui.primary} ${styles.go}`} disabled={phase === 'run'} onClick={run}>
                Snap the ball
              </button>
            </>
          ) : (
            <>
              {question ? (
                <>
                  <h2 className={styles.ask}>{question.text}</h2>
                  <div className={styles.choices} role="group" aria-label="Your answer">
                    {question.choices.map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        className={look(choice)}
                        aria-pressed={choice === answer}
                        disabled={phase === 'done'}
                        onClick={() => {
                          setAnswer(choice)
                          setPhase('done')
                        }}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className={styles.job}>
                  <strong>That’s your job</strong>
                  {job}
                </p>
              )}
              {phase === 'done' && (
                <>
                  {question && (
                    <p className={styles.verdict} role="status">
                      <strong className={isRight ? styles.good : styles.bad}>{isRight ? 'You know it.' : 'Not quite.'}</strong> {question.why}
                    </p>
                  )}
                  <button type="button" data-sound="whistle" className={`${ui.button} ${ui.primary} ${styles.go}`} onClick={run}>
                    Run it again
                  </button>
                  <Link className={styles.more} to="/">
                    See the whole playbook
                  </Link>
                </>
              )}
            </>
          )}
        </div>
      </main>
    </>
  )
}
