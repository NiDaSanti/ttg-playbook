import { ArrowLeft, ClipboardList, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayDiagram } from '../../components/PlayDiagram/PlayDiagram'
import { ScoreBug } from '../../components/ScoreBug/ScoreBug'
import { SideTabs } from '../../components/SideTabs/SideTabs'
import ui from '../../components/ui/ui.module.css'
import { playsFor } from '../../data/book'
import { draftToPlay } from '../../engine/draft'
import {
  MIN_RESULTS,
  downName,
  firstDownOf,
  nextDown,
  suggest,
  worked,
  type Suggestion,
} from '../../engine/results'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import { useResults } from '../../store/results'
import type { Play, Side } from '../../types/play'
import { downSchema, type Down, type Result } from '../../types/result'
import { newId } from '../../utils/newId'
import { DownPicker } from './DownPicker'
import styles from './GameDay.module.css'
import { LogResult, type Logged } from './LogResult'
import { LookPicker } from './LookPicker'

const SUGGESTIONS = 6
const RECENT = 12

function readDown(params: URLSearchParams, firstDown: number): Down {
  const result = downSchema.safeParse({
    down: Number(params.get('down')),
    distance: Number(params.get('to')),
    redZone: params.has('red'),
  })
  return result.success ? result.data : firstDownOf(firstDown)
}

export function GameDay() {
  const drafts = useCustomPlays((state) => state.drafts)
  const { results, add, remove } = useResults()
  const { playersPerSide, firstDown, format } = useLeague((state) => state.league)
  const all = useMemo(
    () => playsFor(playersPerSide, drafts.map(draftToPlay), format),
    [drafts, playersPerSide, format],
  )

  // The situation is in the address, so it survives a look at a play and back.
  const [params, setParams] = useSearchParams()
  const logging = all.find(
    (play) => play.id === params.get('log') && play.category !== 'special-teams',
  )
  const side: Side =
    (logging?.category ?? params.get('side')) === 'defense' ? 'defense' : 'offense'
  const now = readDown(params, firstDown)
  const opponents = all.filter(
    (play) => play.category === (side === 'offense' ? 'defense' : 'offense'),
  )
  const look = opponents.find((play) => play.id === params.get('look'))

  function go(to: { side?: Side; now?: Down; look?: string; log?: string }) {
    const next = { side, now, look: look?.id, ...to }
    setParams(
      {
        side: next.side,
        down: String(next.now.down),
        to: String(next.now.distance),
        ...(next.now.redZone && { red: '1' }),
        ...(next.look && { look: next.look }),
        ...(next.log && { log: next.log }),
      },
      { replace: true },
    )
  }

  const suggestions = useMemo(
    () => suggest(all.filter((play) => play.category === side), now, look, results, firstDown),
    // `now` is a new object on every render, so its values are listed instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, side, now.down, now.distance, now.redZone, look, results, firstDown],
  )
  const recent = results.filter((result) => result.side === side).slice(-RECENT).reverse()

  function save({ now: then, look: opponentId, yards, ending }: Logged): boolean {
    if (!logging) return false
    const isSaved = add({
      ...then,
      id: newId('result'),
      playId: logging.id,
      playName: logging.name,
      teamSize: playersPerSide,
      side,
      opponentId: opponentId || undefined,
      yards,
      ending,
      at: new Date().toISOString(),
    })
    // The next look is unknown until they line up again.
    if (isSaved) go({ now: nextDown(then, { yards, ending }, firstDown), look: '' })
    return isSaved
  }

  function handleRemove(result: Result) {
    if (!window.confirm(`Delete this ${result.playName} result?`)) return
    if (!remove(result.id)) window.alert("Your browser wouldn't delete the result.")
  }

  const tabs = (
    <SideTabs
      label="Your side of the ball"
      active={side}
      onChange={(next) => go({ side: next, look: '' })}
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
        subtitle={`${downName(now)}${now.redZone ? ', red zone' : ''}`}
        info={tabs}
      >
        <Link className={ui.button} to={`/call-sheet?side=${side}`} aria-label="Call sheet">
          <ClipboardList size={18} aria-hidden /> <span className={styles.wide}>Call sheet</span>
        </Link>
      </PageHeader>
      <main className={styles.page}>
        <section className={styles.panel} aria-label="Situation">
          <ScoreBug side={side} down={downName(now)} redZone={now.redZone} />
          <div className={styles.topTabs}>{tabs}</div>
          <DownPicker value={now} onChange={(value) => go({ now: value })} />
          <LookPicker
            side={side}
            plays={opponents}
            value={look?.id ?? ''}
            onChange={(id) => go({ look: id })}
          />
        </section>
        <div className={styles.board}>
          <section aria-label="Suggested calls">
            <h2 className={styles.heading}>Suggested calls</h2>
            <ol className={styles.calls}>
              {suggestions.slice(0, SUGGESTIONS).map((suggestion, i) => (
                <Call
                  key={suggestion.play.id}
                  suggestion={suggestion}
                  look={look}
                  isBest={i === 0}
                  onLog={() => go({ log: suggestion.play.id })}
                />
              ))}
            </ol>
            {suggestions.length === 0 && (
              <p className={styles.empty}>
                No {side} plays for {playersPerSide} players yet.{' '}
                <Link to="/plays/new">Draw one</Link> and it shows up here.
              </p>
            )}
            <label className={styles.other} hidden={suggestions.length <= SUGGESTIONS}>
              <span>Called something else?</span>
              <select
                className={styles.select}
                value=""
                onChange={(event) => go({ log: event.target.value })}
              >
                <option value="">Pick a play to log</option>
                {suggestions.slice(SUGGESTIONS).map(({ play }) => (
                  <option key={play.id} value={play.id}>
                    {play.name}
                  </option>
                ))}
              </select>
            </label>
          </section>
          <section aria-label="Results">
            <h2 className={styles.heading}>Latest results</h2>
            {recent.length === 0 ? (
              <p className={styles.empty}>
                Nothing logged yet. After each snap, tap Log result on the play you called.
              </p>
            ) : (
              <ul className={styles.results}>
                {recent.map((result) => (
                  <li key={result.id} className={styles.result}>
                    <span
                      className={`${styles.mark} ${worked(result) ? styles.good : ''}`}
                    >
                      {worked(result) ? 'Worked' : 'Stopped'}
                    </span>
                    <span className={styles.resultText}>
                      <strong>{result.playName}</strong>
                      <span>{describe(result, all.find(({ id }) => id === result.opponentId)?.name)}</span>
                    </span>
                    <button
                      type="button"
                      className={ui.iconButton}
                      aria-label={`Delete ${result.playName} result`}
                      onClick={() => handleRemove(result)}
                    >
                      <Trash2 size={18} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
      {logging && (
        <LogResult
          key={logging.id}
          play={logging}
          side={side}
          now={now}
          look={look?.id ?? ''}
          opponents={opponents}
          onSave={save}
          onClose={() => go({})}
        />
      )}
    </>
  )
}

function describe(result: Result, opponent?: string): string {
  const ending = { normal: '', touchdown: ', touchdown', turnover: ', turnover' }[result.ending]
  const yards = `${String(result.yards).replace('-', '−')} yd`
  return `${downName(result)}: ${yards}${ending}${opponent ? `, vs ${opponent}` : ''}`
}

type CallProps = { suggestion: Suggestion; look?: Play; isBest: boolean; onLog: () => void }

function Call({ suggestion, look, isBest, onLog }: CallProps) {
  const { play, chance, tries, wins, reasons } = suggestion
  const needed = MIN_RESULTS - tries
  return (
    <li className={`${styles.call} ${isBest ? styles.best : ''}`}>
      <Link className={styles.diagram} to={`/plays/${play.id}${look ? `?vs=${look.id}` : ''}`} aria-label={`Watch ${play.name}`}>
        <PlayDiagram play={play} />
      </Link>
      <div className={styles.callText}>
        <h3 className={styles.callName}>{play.name}</h3>
        {reasons.length > 0 && <p className={styles.reasons}>{reasons.join('. ')}</p>}
        {needed > 0 ? (
          <p className={styles.reasons}>
            {tries === 0 ? 'No results yet' : `Worked ${wins} of ${tries}`}
          </p>
        ) : (
          <p className={styles.chance}>
            <strong>{Math.round(chance * 100)}%</strong> likely, worked {wins} of {tries}
          </p>
        )}
      </div>
      <button
        type="button"
        className={`${ui.button} ${isBest ? ui.primary : ''} ${styles.log}`}
        aria-label={`Log result: ${play.name}`}
        onClick={onLog}
      >
        Log result
      </button>
    </li>
  )
}
