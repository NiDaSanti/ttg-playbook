import { ArrowLeft, ChartColumn, ClipboardList } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayDiagram } from '../../components/PlayDiagram/PlayDiagram'
import { SideTabs } from '../../components/SideTabs/SideTabs'
import { Stepper } from '../../components/Stepper/Stepper'
import ui from '../../components/ui/ui.module.css'
import { playsFor } from '../../data/book'
import { hasCalls, sectionAt } from '../../engine/callSheet'
import { draftToPlay } from '../../engine/draft'
import { afterPlay, callName, gameFieldOf, kickoff, moveBall, placeAt, spotName, switchSides, type GameField, type Moment, type Placed } from '../../engine/drive'
import { logOf, periodOf, scoreOf, secondHalfSide, teamWith, timeoutsLeft, type Entry } from '../../engine/gameLog'
import { gameRulesOf, isSecondHalf, periodName } from '../../engine/gameRules'
import { isRun } from '../../engine/matchup'
import { currentGame, gameName, scorebookOf } from '../../engine/playerStats'
import { MIN_RESULTS, downName, freshFirst, suggest, type Suggestion } from '../../engine/results'
import { useCustomPlays } from '../../store/customPlays'
import { findGame, isThisGame, keepGame } from '../../store/game'
import { useGameEvents } from '../../store/gameEvents'
import { useGames } from '../../store/games'
import { useLeague } from '../../store/league'
import { useResults } from '../../store/results'
import { sheetIdOf, useSheets } from '../../store/sheets'
import { useTeammates } from '../../store/teammates'
import { useTracking } from '../../store/tracking'
import type { GameEvent, Team } from '../../types/game'
import type { Play, Side } from '../../types/play'
import { downSchema, type Result } from '../../types/result'
import { newId } from '../../utils/newId'
import { AfterPlay, type Ended } from './AfterPlay'
import { FieldStrip } from './FieldStrip'
import styles from './GameDay.module.css'
import { ActionPanel, GameActions, type Action, type Happened } from './GameActions'
import { GameScore } from './GameScore'
import { LastEntry } from './LastEntry'
import { LookPicker } from './LookPicker'
import { Recap } from './Recap'
import { RunningPlay } from './RunningPlay'

const BACKUPS = 3
// About how far a punt goes, to start the ball close to where it ends.
const PUNT = 35
// How many of the last calls count as "just called".
const JUST_NOW = 5
const DOWNS = [1, 2, 3, 4]
// These don't move the ball, so taking one back doesn't either.
const STAYS: GameEvent['kind'][] = ['score', 'timeout', 'extra-point']

// The down in the address. A link from the call sheet might not say where the ball is.
function readDown(params: URLSearchParams, field: GameField): Placed | undefined {
  const { data } = downSchema.safeParse({
    down: Number(params.get('down')),
    distance: Number(params.get('to')),
    redZone: params.has('red'),
    spot: params.has('at') ? Number(params.get('at')) : undefined,
  })
  if (!data) return undefined
  return placeAt(field, data.spot ?? (data.redZone ? field.length - field.redZone : field.start), data.down, data.distance)
}

export function GameDay() {
  const drafts = useCustomPlays((state) => state.drafts)
  const { results, add, remove } = useResults()
  const league = useLeague((state) => state.league)
  const { playersPerSide, firstDown, format } = league
  const field = useMemo(() => gameFieldOf(league), [league])
  const sheetId = sheetIdOf(league)
  const sheet = useSheets(({ sheets }) => sheets.find(({ id }) => id === sheetId))
  const all = useMemo(() => playsFor(playersPerSide, drafts.map(draftToPlay), format), [drafts, playersPerSide, format])

  // Player stats only come up once there are players.
  const teammates = useTeammates((state) => state.teammates)
  const tracking = useTracking((state) => state.tracking)
  const { games, save: saveGame } = useGames()
  const hasStats = teammates.length > 0 && Object.values(tracking).includes(true)
  const { events, save: saveEvent, remove: removeEvent } = useGameEvents()
  const rules = gameRulesOf(sheetId)
  const game = currentGame(games, [...results, ...events], sheetId, isThisGame)
  const log = logOf(game?.id, results, events)
  const last = log.at(-1)
  const period = periodOf(log)
  const inGame = game ? results.filter(({ gameId }) => gameId === game.id) : []
  // Whoever threw last, or the only quarterback there is.
  const quarterbacks = teammates.filter(({ group }) => group === 'QB')
  const lastThrower = inGame.flatMap(({ credits = [] }) => credits).filter(({ did }) => did === 'threw').at(-1)?.playerId
  const thrower = teammates.find(({ id }) => id === lastThrower)?.id ?? (quarterbacks.length === 1 ? quarterbacks[0].id : undefined)

  // Where the game is up to is in the address, so it survives a look at a play and back. It's
  // saved too, for coming back from anywhere else.
  const [params, setParams] = useSearchParams()
  const inAddress = readDown(params, field)
  const kept = inAddress ? undefined : findGame(sheetId)
  const called = all.find((play) => play.id === (params.get('log') ?? kept?.log) && play.category !== 'special-teams')
  const wanted = called?.category ?? params.get('side') ?? kept?.side
  const side: Side = wanted === 'defense' ? 'defense' : 'offense'
  const now = inAddress ?? (kept ? placeAt(field, kept.now.spot, kept.now.down, kept.now.distance) : kickoff(field))
  const opponents = all.filter((play) => play.category === (side === 'offense' ? 'defense' : 'offense'))
  const look = opponents.find((play) => play.id === (params.get('look') ?? kept?.look))

  // While something is being dragged. Browsers don't let the address change that often.
  const [held, setHeld] = useState<Placed>()
  const shown = held ?? now
  // Where the play that was called ended, until it's saved.
  const [end, setEnd] = useState<number>()
  const [failed, setFailed] = useState(false)
  // A kick or a penalty being put in, in place of a play.
  const [action, setAction] = useState<Action>()
  const [isRecap, setIsRecap] = useState(false)
  // A backup the coach wants to see big, for as long as it's this down.
  const moment = `${side} ${now.down} ${now.distance} ${now.spot}`
  const [picked, setPicked] = useState<{ id: string; moment: string }>()

  function go(to: { side?: Side; now?: Placed; look?: string; log?: string }) {
    const next = { side, now, look: look?.id, ...to }
    setHeld(undefined)
    setEnd(undefined)
    setFailed(false)
    setAction(undefined)
    keepGame({ sheet: sheetId, side: next.side, now: next.now, look: next.look || undefined, log: next.log })
    setParams(
      {
        side: next.side,
        down: String(next.now.down),
        to: String(next.now.distance),
        at: String(next.now.spot),
        ...(next.now.redZone && { red: '1' }),
        ...(next.look && { look: next.look }),
        ...(next.log && { log: next.log }),
      },
      { replace: true },
    )
  }
  // The next look is unknown until they line up again.
  const goTo = (next: Moment) => go({ ...next, look: '' })

  function place(next: Placed, isDone: boolean) {
    if (isDone) go({ now: next })
    else setHeld(next)
  }

  const isPlanned = hasCalls(sheet, side)
  const numbers = isPlanned ? sheet?.[side].numbers : undefined
  const suggestions = useMemo(() => {
    const ranked = suggest(all.filter((play) => play.category === side), now, look, results, firstDown)
    const recent = results.filter((result) => result.side === side && isThisGame(result.at)).slice(-JUST_NOW)
    // What the coach planned for this down comes first, then the rest of the sheet. Everything else
    // is still in the list.
    const planned = (isPlanned && sheet?.[side].sections[sectionAt(now, firstDown)]) || []
    const place = ({ play }: Suggestion) => (planned.includes(play.id) ? 0 : numbers?.[play.id] ? 1 : 2)
    return freshFirst(ranked, recent).sort((a, b) => place(a) - place(b))
    // `now` is a new object on every render, so its values are listed instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, side, now.down, now.distance, now.redZone, look, results, firstDown, isPlanned, numbers, sheet])
  const shownId = called?.id ?? (picked?.moment === moment ? picked.id : undefined)
  const best = suggestions.find(({ play }) => play.id === shownId) ?? suggestions[0]
  const others = suggestions.filter((suggestion) => suggestion !== best)
  const nameOf = (play: Play) => `${numbers?.[play.id] ? `${numbers[play.id]}. ` : ''}${play.name}`
  // Someone to run it against, when nobody has said what the other team is in.
  const foe = look ?? (best && (opponents.find(({ id }) => id === best.play.beats) ?? opponents.find(({ kind }) => kind === 'coverage') ?? opponents[0]))

  function startGame(opponent?: string): string | undefined {
    const id = newId('game')
    return saveGame({ id, sheet: sheetId, opponent: opponent || undefined, at: new Date().toISOString() }) ? id : undefined
  }

  // Something besides a play. Without `next`, the ball stays where it is.
  function happen({ next, ...what }: Omit<Happened, 'next'> & { next?: Moment }) {
    const gameId = game?.id ?? startGame()
    const event = gameId && { points: 0, ...what, ...now, id: newId('event'), gameId, side, at: new Date().toISOString() }
    if (!event || !saveEvent(event)) return setFailed(true)
    setFailed(false)
    if (next) goTo(next)
    if (what.period && isSecondHalf(what.period, rules)) setIsRecap(true)
  }

  function save({ yards, ending, how, credits }: Ended) {
    if (!called) return
    const gameId = game?.id ?? startGame()
    if (!gameId) return setFailed(true)
    const isSaved = add({
      ...now,
      id: newId('result'),
      playId: called.id,
      playName: called.name,
      teamSize: playersPerSide,
      side,
      opponentId: look?.id,
      yards,
      ending,
      gameId,
      how,
      credits,
      at: new Date().toISOString(),
    })
    if (!isSaved) return setFailed(true)
    goTo(afterPlay({ side, now }, { yards, ending }, field))
  }

  const removeEntry = (entry: Entry) => (entry.type === 'play' ? remove : removeEvent)(entry.id)

  // Back to right before it happened. For a play, that's with it still called.
  function undo() {
    if (!last) return
    if (!removeEntry(last)) return setFailed(true)
    const was = last.type === 'play' ? last.play : last.event
    const place = { side: last.side, now: placeAt(field, was.spot ?? now.spot, was.down, was.distance) }
    if (last.type === 'play') go({ ...place, look: last.play.opponentId, log: last.play.playId })
    else if (!STAYS.includes(last.event.kind)) goTo(place)
  }

  // The other team scored on the turnover or the punt, then kicks it back.
  function runBack() {
    if (!last) return
    const isSaved = last.type === 'play' ? add({ ...last.play, returned: true }) : saveEvent({ ...last.event, returned: true })
    if (!isSaved) return setFailed(true)
    goTo({ side: last.side, now: kickoff(field) })
  }

  function handleRemove(entry: Entry) {
    if (!window.confirm(`Delete “${describe(entry).title}”? The score and stats change with it.`)) return
    if (!removeEntry(entry)) window.alert("Your browser wouldn't delete it.")
  }

  const them = game?.opponent
  function describe(entry: Entry): { title: string; text: string } {
    if (entry.type === 'play') return { title: entry.play.playName, text: aboutPlay(entry.play, all.find(({ id }) => id === entry.play.opponentId)?.name) }
    return aboutEvent(entry.event, them ?? 'They', (number) => periodName(number, rules))
  }
  function lastText(entry: Entry) {
    const { title, text } = describe(entry)
    return text ? `${title}: ${text}` : title
  }

  const isPunting = action === 'punt'
  const puntEnd = end ?? Math.min(field.length, now.spot + PUNT)
  const tabs = (
    <SideTabs
      label="Your side of the ball"
      active={side}
      onChange={(next) => next !== side && goTo(switchSides({ side, now }, field))}
      tabs={[
        { side: 'offense', title: "We're on offense" },
        { side: 'defense', title: "We're on defense" },
      ]}
    />
  )

  return (
    <>
      <PageHeader
        start={
          <Link className={ui.iconButton} to="/" aria-label="Dashboard">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Game Day"
        subtitle={them ? `Against ${them}` : periodName(period, rules)}
        info={tabs}
      >
        <button type="button" className={ui.button} aria-label="Recap" aria-pressed={isRecap} onClick={() => setIsRecap(!isRecap)}>
          <ChartColumn size={18} aria-hidden /> <span className={styles.wide}>Recap</span>
        </button>
        <Link className={ui.button} to={{ pathname: '/call-sheet', search: params.has('down') ? params.toString() : `side=${side}` }} aria-label="Call sheet">
          <ClipboardList size={18} aria-hidden /> <span className={styles.wide}>Call sheet</span>
        </Link>
      </PageHeader>
      <main className={styles.page}>
        <div className={styles.topTabs}>{tabs}</div>
        <GameScore
          score={scoreOf(log)}
          timeouts={timeoutsLeft(log, rules)}
          allTimeouts={rules.timeouts}
          period={periodName(period, rules)}
          down={callName(shown, field)}
          spot={spotName(shown.spot, side, field)}
          redZone={shown.redZone}
          withBall={teamWith(side)}
          opponent={them}
          onFix={(team: Team, points) => happen({ kind: 'score', team, points })}
          onTimeout={(team: Team) => happen({ kind: 'timeout', team })}
          onName={(opponent) => setFailed(!(game ? saveGame({ ...game, opponent: opponent || undefined }) : startGame(opponent)))}
        />
        {last && !called && !action && (
          <LastEntry
            last={last}
            text={lastText(last)}
            rules={rules}
            them={them ?? 'they'}
            failed={failed}
            onExtra={(team, points) => happen({ kind: 'extra-point', team, points })}
            onReturned={runBack}
            onUndo={undo}
          />
        )}
        {!last && failed && !called && !action && (
          <p className={styles.error} role="alert">
            Your browser wouldn’t save that. Its storage may be full or turned off.
          </p>
        )}
        {isRecap ? (
          <Recap
            log={log}
            rules={rules}
            title={game ? gameName(game) : 'This game'}
            them={them ?? 'Them'}
            isRunPlay={(id) => all.some((play) => play.id === id && play.category === 'offense' && isRun(play))}
            nameOf={(id) => all.find((play) => play.id === id)?.name}
            describe={describe}
            onRemove={handleRemove}
            onNew={() => {
              if (!startGame()) return setFailed(true)
              setIsRecap(false)
              goTo({ side, now: kickoff(field) })
            }}
          />
        ) : (
          <>
            <section className={styles.panel} aria-label="Situation">
              <FieldStrip
                field={field}
                side={side}
                now={shown}
                end={called ? (end ?? now.spot) : isPunting ? puntEnd : undefined}
                onBall={(spot, isDone) => (called || isPunting ? setEnd(spot) : place(moveBall(now, spot, field), isDone))}
                onLine={called || isPunting ? undefined : (spot, isDone) => place(placeAt(field, now.spot, now.down, spot - now.spot), isDone)}
              />
              <div className={styles.situation}>
                {!called && (
                  <>
                    <div className={styles.choices} role="group" aria-label="Down">
                      {/* 1st starts over from where the ball is, like for a new drive. */}
                      {DOWNS.map((down) => (
                        <button key={down} type="button" aria-pressed={down === now.down} onClick={() => go({ now: down === 1 ? placeAt(field, now.spot, 1, firstDown) : { ...now, down } })}>
                          {downName({ down, distance: 0 }).split(' ')[0]}
                        </button>
                      ))}
                    </div>
                    <Stepper
                      label="Yards to go"
                      value={shown.distance}
                      min={1}
                      max={field.length - now.spot}
                      steps={[1]}
                      onChange={(distance) => go({ now: placeAt(field, now.spot, now.down, distance) })}
                    />
                  </>
                )}
                <LookPicker side={side} plays={opponents} value={look?.id ?? ''} onChange={(id) => go({ look: id, log: called?.id })} />
              </div>
            </section>

            {best ? (
              <div className={styles.board}>
                <section className={styles.call} aria-label={called ? 'The call' : 'Call this'}>
                  <div className={styles.callText}>
                    {numbers?.[best.play.id] !== undefined && <span className={styles.number}>{numbers[best.play.id]}</span>}
                    <div className={styles.titles}>
                      <h2 className={styles.callName}>{best.play.name}</h2>
                      <p className={styles.reasons}>{whyOf(best) || (foe ? `Shown against ${foe.name}` : '')}</p>
                    </div>
                    <Link className={ui.button} to={`/plays/${best.play.id}${look ? `?vs=${look.id}` : ''}`}>
                      Details
                    </Link>
                  </div>
                  <RunningPlay key={`${best.play.id} ${foe?.id}`} play={best.play} opponent={foe} field={field} now={shown} />
                  {!called && !action && (
                    <button type="button" data-sound="whistle" className={`${ui.button} ${ui.primary} ${styles.big}`} onClick={() => go({ log: best.play.id })}>
                      Call it
                    </button>
                  )}
                </section>
                {called ? (
                  <AfterPlay
                    field={field}
                    moment={{ side, now }}
                    end={end ?? now.spot}
                    isRun={side === 'offense' && isRun(called)}
                    stats={hasStats ? { teammates, book: scorebookOf(sheetId), tracking, thrower } : undefined}
                    failed={failed}
                    onDone={save}
                    onBack={() => go({})}
                  />
                ) : action ? (
                  <ActionPanel key={action} action={action} rules={rules} moment={{ side, now }} field={field} end={puntEnd} failed={failed} onDone={happen} onBack={() => go({})} />
                ) : (
                  <div className={styles.aside}>
                    <GameActions
                      rules={rules}
                      moment={{ side, now }}
                      field={field}
                      period={period}
                      atHalf={isSecondHalf(period + 1, rules) ? { side: secondHalfSide(log), now: kickoff(field) } : undefined}
                      onOpen={setAction}
                      onDone={happen}
                    />
                    <section className={styles.backups} aria-label="Backups">
                      <h2 className={styles.heading}>{isPlanned ? 'Also on your sheet' : 'Or try'}</h2>
                      <ul>
                        {others.slice(0, BACKUPS).map((suggestion) => (
                          <li key={suggestion.play.id}>
                            <button type="button" className={styles.backup} onClick={() => setPicked({ id: suggestion.play.id, moment })}>
                              <PlayDiagram play={suggestion.play} />
                              <span>
                                <strong>{nameOf(suggestion.play)}</strong>
                                <span className={styles.reasons}>{whyOf(suggestion)}</span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                      {others.length > BACKUPS && (
                        <select className={styles.select} aria-label="Find another play" value="" onChange={(event) => setPicked({ id: event.target.value, moment })}>
                          <option value="">Find another play</option>
                          {others.slice(BACKUPS).map(({ play }) => (
                            <option key={play.id} value={play.id}>
                              {nameOf(play)}
                            </option>
                          ))}
                        </select>
                      )}
                    </section>
                  </div>
                )}
              </div>
            ) : (
              <p className={styles.empty}>
                No {side} plays for {playersPerSide} players yet. <Link to="/plays/new">Draw one</Link> and it shows up here.
              </p>
            )}

          </>
        )}
      </main>
    </>
  )
}

// Why it's a good call, in a few words. A percentage needs enough results to mean something.
function whyOf({ chance, tries, wins, reasons }: Suggestion): string {
  const record = tries === 0 ? '' : `${tries >= MIN_RESULTS ? `${Math.round(chance * 100)}% likely, worked` : 'Worked'} ${wins} of ${tries}`
  return [...reasons, record].filter(Boolean).join('. ')
}

function aboutPlay(result: Result, opponent?: string): string {
  const ending = { normal: '', touchdown: ', touchdown', turnover: result.returned ? ', turnover, run back for a touchdown' : ', turnover', safety: ', safety' }[result.ending]
  const yards = `${String(result.yards).replace('-', '−')} yd`
  return `${downName(result)}: ${yards}${ending}${opponent ? `, vs ${opponent}` : ''}`
}

function aboutEvent({ kind, team, points, yards, returned, period = 1 }: GameEvent, them: string, nameOf: (period: number) => string): { title: string; text: string } {
  const who = team === 'us' ? 'We' : them
  switch (kind) {
    case 'punt':
      return yards === undefined
        ? { title: `${who} gave the ball up`, text: '' }
        : { title: `${who} punted`, text: returned ? 'run back for a touchdown' : `${yards} yd after the return` }
    case 'field-goal':
      return { title: `${who} kicked a field goal`, text: `${yards} yd, ${points > 0 ? 'good' : 'no good'}` }
    case 'extra-point':
      return { title: `${who} went for the extra point`, text: points > 0 ? `+${points}` : 'no good' }
    case 'penalty':
      return { title: team === 'us' ? 'Penalty on us' : `Penalty on ${them === 'They' ? 'them' : them}`, text: `${yards} yd` }
    case 'timeout':
      return { title: `${who} took a timeout`, text: '' }
    case 'period':
      return { title: `${nameOf(period)} started`, text: '' }
    case 'score':
      return { title: 'Score changed', text: `${team === 'us' ? 'us' : them === 'They' ? 'them' : them} ${points > 0 ? `+${points}` : `−${-points}`}` }
  }
}
