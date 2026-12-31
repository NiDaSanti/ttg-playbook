import { ArrowLeft, ClipboardList, Trash2, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayDiagram } from '../../components/PlayDiagram/PlayDiagram'
import { ScoreBug } from '../../components/ScoreBug/ScoreBug'
import { SideTabs } from '../../components/SideTabs/SideTabs'
import { Stepper } from '../../components/Stepper/Stepper'
import ui from '../../components/ui/ui.module.css'
import { playsFor } from '../../data/book'
import { hasCalls, sectionAt } from '../../engine/callSheet'
import { draftToPlay } from '../../engine/draft'
import { afterPlay, callName, gameFieldOf, kickoff, moveBall, placeAt, spotName, switchSides, type GameField, type Moment, type Placed } from '../../engine/drive'
import { isRun } from '../../engine/matchup'
import { MIN_RESULTS, downName, freshFirst, suggest, worked, type Suggestion } from '../../engine/results'
import { useCustomPlays } from '../../store/customPlays'
import { findGame, isThisGame, keepGame } from '../../store/game'
import { useLeague } from '../../store/league'
import { useResults } from '../../store/results'
import { sheetIdOf, useSheets } from '../../store/sheets'
import type { Play, Side } from '../../types/play'
import { downSchema, type Result } from '../../types/result'
import { newId } from '../../utils/newId'
import { AfterPlay, type Ended } from './AfterPlay'
import { FieldStrip } from './FieldStrip'
import styles from './GameDay.module.css'
import { LookPicker } from './LookPicker'
import { RunningPlay } from './RunningPlay'

const BACKUPS = 3
const RECENT = 8
// How many of the last calls count as "just called".
const JUST_NOW = 5
const DOWNS = [1, 2, 3, 4]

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
  // The last one logged here, so a wrong tap can be taken back.
  const [lastId, setLastId] = useState<string>()
  const last = results.find(({ id }) => id === lastId)
  // A backup the coach wants to see big, for as long as it's this down.
  const moment = `${side} ${now.down} ${now.distance} ${now.spot}`
  const [picked, setPicked] = useState<{ id: string; moment: string }>()

  function go(to: { side?: Side; now?: Placed; look?: string; log?: string }) {
    const next = { side, now, look: look?.id, ...to }
    setHeld(undefined)
    setEnd(undefined)
    setFailed(false)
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
  const recent = results.filter((result) => result.side === side).slice(-RECENT).reverse()
  const nameOf = (play: Play) => `${numbers?.[play.id] ? `${numbers[play.id]}. ` : ''}${play.name}`
  // Someone to run it against, when nobody has said what the other team is in.
  const foe = look ?? (best && (opponents.find(({ id }) => id === best.play.beats) ?? opponents.find(({ kind }) => kind === 'coverage') ?? opponents[0]))

  function save({ yards, ending }: Ended) {
    if (!called) return
    const id = newId('result')
    const isSaved = add({
      ...now,
      id,
      playId: called.id,
      playName: called.name,
      teamSize: playersPerSide,
      side,
      opponentId: look?.id,
      yards,
      ending,
      at: new Date().toISOString(),
    })
    if (!isSaved) return setFailed(true)
    setLastId(id)
    goTo(afterPlay({ side, now }, { yards, ending }, field))
  }

  // Back to right after that snap, with the play still called.
  function undo() {
    if (!last || !remove(last.id)) return
    go({ side: last.side, now: placeAt(field, last.spot ?? now.spot, last.down, last.distance), look: last.opponentId, log: last.playId })
  }

  function handleRemove(result: Result) {
    if (!window.confirm(`Delete this ${result.playName} result?`)) return
    if (!remove(result.id)) window.alert("Your browser wouldn't delete the result.")
  }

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
        subtitle={`${callName(shown, field)}, ${spotName(shown.spot, side, field)}`}
        info={tabs}
      >
        <Link className={ui.button} to={{ pathname: '/call-sheet', search: params.has('down') ? params.toString() : `side=${side}` }} aria-label="Call sheet">
          <ClipboardList size={18} aria-hidden /> <span className={styles.wide}>Call sheet</span>
        </Link>
      </PageHeader>
      <main className={styles.page}>
        <section className={styles.panel} aria-label="Situation">
          <div className={styles.topTabs}>{tabs}</div>
          <FieldStrip
            field={field}
            side={side}
            now={shown}
            end={called && (end ?? now.spot)}
            onBall={(spot, isDone) => (called ? setEnd(spot) : place(moveBall(now, spot, field), isDone))}
            onLine={called ? undefined : (spot, isDone) => place(placeAt(field, now.spot, now.down, spot - now.spot), isDone)}
          />
          <div className={styles.situation}>
            <ScoreBug side={spotName(shown.spot, side, field)} down={callName(shown, field)} redZone={shown.redZone} />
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
          {last && !called && (
            <p className={styles.last} role="status">
              <span>
                Saved: <strong>{last.playName}</strong>, {describe(last)}
              </span>
              <button type="button" className={ui.button} onClick={undo}>
                <Undo2 size={17} aria-hidden /> Undo
              </button>
            </p>
          )}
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
              <RunningPlay key={`${best.play.id} ${foe?.id}`} play={best.play} opponent={foe} />
              {!called && (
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
                failed={failed}
                onDone={save}
                onBack={() => go({})}
              />
            ) : (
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
            )}
          </div>
        ) : (
          <p className={styles.empty}>
            No {side} plays for {playersPerSide} players yet. <Link to="/plays/new">Draw one</Link> and it shows up here.
          </p>
        )}

        {recent.length > 0 && !called && (
          <section aria-label="Results">
            <h2 className={styles.heading}>Latest results</h2>
            <ul className={styles.results}>
              {recent.map((result) => (
                <li key={result.id} className={styles.result}>
                  <span className={`${styles.mark} ${worked(result) ? styles.good : ''}`}>{worked(result) ? 'Worked' : 'Stopped'}</span>
                  <span className={styles.resultText}>
                    <strong>{result.playName}</strong>
                    <span>{describe(result, all.find(({ id }) => id === result.opponentId)?.name)}</span>
                  </span>
                  <button type="button" className={ui.iconButton} aria-label={`Delete ${result.playName} result`} onClick={() => handleRemove(result)}>
                    <Trash2 size={18} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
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

function describe(result: Result, opponent?: string): string {
  const ending = { normal: '', touchdown: ', touchdown', turnover: ', turnover' }[result.ending]
  const yards = `${String(result.yards).replace('-', '−')} yd`
  return `${downName(result)}: ${yards}${ending}${opponent ? `, vs ${opponent}` : ''}`
}
