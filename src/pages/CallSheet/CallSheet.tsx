import { ArrowLeft, Pencil, Printer, Scale, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { SideTabs } from '../../components/SideTabs/SideTabs'
import ui from '../../components/ui/ui.module.css'
import { playsFor } from '../../data/book'
import { NO_CALLS, addCall, fillCalls, hasCalls, newSheet, removeCall, sectionAt, sectionsFor, withoutMissing } from '../../engine/callSheet'
import { draftToPlay } from '../../engine/draft'
import { ELEVEN } from '../../engine/league'
import { downName } from '../../engine/results'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import { useResults } from '../../store/results'
import { sheetIdOf, useSheets } from '../../store/sheets'
import { useStarred } from '../../store/starred'
import type { Side } from '../../types/play'
import { downSchema } from '../../types/result'
import type { Calls, SheetSection } from '../../types/sheet'
import { Answers } from './Answers'
import styles from './CallSheet.module.css'
import { PickPlays } from './PickPlays'
import { SheetPart } from './SheetPart'
import { PrintWindow } from './PrintWindow'
import { SheetPrint } from './SheetPrint'
import type { Half, Paper } from './paper'

// The coach's plan for the game: what to call in each situation, by number.
export function CallSheet() {
  const [params, setParams] = useSearchParams()
  const side: Side = params.get('side') === 'defense' ? 'defense' : 'offense'
  const league = useLeague((state) => state.league)
  const { playersPerSide, firstDown, format } = league
  const drafts = useCustomPlays((state) => state.drafts)
  const starred = useStarred((state) => state.starred)
  const results = useResults((state) => state.results)
  const { sheets, save } = useSheets()
  const [isEditing, setIsEditing] = useState(false)
  const [picking, setPicking] = useState<SheetSection>()
  const [failed, setFailed] = useState(false)
  // What the print window is showing. Closed, the browser's own print button gives the sheet.
  const [printing, setPrinting] = useState<Paper>()

  const plays = useMemo(() => playsFor(playersPerSide, drafts.map(draftToPlay), format), [drafts, playersPerSide, format])
  const id = sheetIdOf(league)
  const sheet = sheets.find((one) => one.id === id) ?? newSheet(id)
  const calls = withoutMissing(sheet[side], plays)
  const isFilled = hasCalls(sheet, side)
  const sections = sectionsFor(side, firstDown)
  const canCompare = playersPerSide === ELEVEN
  const isAnswers = canCompare && params.get('view') === 'answers'

  // Coming from Game Day, the down comes along, so the right part is marked.
  const now = downSchema.safeParse({ down: Number(params.get('down')), distance: Number(params.get('to')), redZone: params.has('red') }).data
  const current = now && !isEditing ? sectionAt(now, firstDown) : undefined
  const game = new URLSearchParams(params)
  game.delete('view')
  const gameDay = `/game-day?${game.size > 0 ? game : `side=${side}`}`

  function go(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params)
    for (const [name, value] of Object.entries(changes)) {
      if (value === undefined) next.delete(name)
      else next.set(name, value)
    }
    setParams(next, { replace: true })
  }

  const change = (next: Calls) => setFailed(!save({ ...sheet, [side]: next }))
  const fill = () => change(fillCalls(calls, { plays, side, starred, own: drafts.map((draft) => draft.id), results, firstDown }))
  const hasGaps = sections.some(({ section }) => (calls.sections[section] ?? []).length === 0)

  // This side first, then the other one if it has a sheet too.
  const halves: Half[] = [side, side === 'offense' ? ('defense' as const) : ('offense' as const)]
    .filter((one) => hasCalls(sheet, one))
    .map((one) => ({ side: one, calls: withoutMissing(sheet[one], plays), sections: sectionsFor(one, firstDown) }))

  const tabs = (
    <SideTabs
      label="Your side of the ball"
      active={side}
      onChange={(next) => {
        setPicking(undefined)
        go({ side: next, look: undefined, log: undefined })
      }}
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
          isAnswers ? (
            <button type="button" className={ui.iconButton} aria-label="Back to the call sheet" onClick={() => go({ view: undefined })}>
              <ArrowLeft aria-hidden />
            </button>
          ) : (
            <Link className={ui.iconButton} to={gameDay} aria-label="Game Day">
              <ArrowLeft aria-hidden />
            </Link>
          )
        }
        title={isAnswers ? 'What beats what' : 'Call Sheet'}
        subtitle={isAnswers ? '20 of our plays' : now ? `${downName(now)}${now.redZone ? ', red zone' : ''}` : sheet.name || 'Your plan for the game'}
        info={tabs}
      >
        {!isAnswers && isFilled && (
          <button type="button" className={`${ui.button} ${isEditing ? ui.primary : ''}`} aria-label={isEditing ? 'Done editing' : 'Edit the sheet'} onClick={() => setIsEditing(!isEditing)}>
            {isEditing ? (
              'Done'
            ) : (
              <>
                <Pencil size={17} aria-hidden /> <span className={styles.wide}>Edit</span>
              </>
            )}
          </button>
        )}
      </PageHeader>
      <main className={styles.page}>
        <div className={styles.topTabs}>{tabs}</div>
        {isAnswers ? (
          <Answers side={side} />
        ) : (
          <>
            {failed && (
              <p className={styles.error} role="alert">
                Your browser wouldn’t save that. Its storage may be full or turned off.
              </p>
            )}
            {!isFilled && !isEditing ? (
              <section className={styles.start}>
                <h2>Plan what you’ll call before the game</h2>
                <p>A few plays for each situation, each with a number. Print it for the sideline, and print wristbands for your players.</p>
                <div className={styles.buttons}>
                  <button type="button" className={`${ui.button} ${ui.primary}`} onClick={fill}>
                    <Wand2 size={18} aria-hidden /> Fill it for me
                  </button>
                  <button type="button" className={ui.button} onClick={() => setIsEditing(true)}>
                    Pick my own
                  </button>
                </div>
                <p className={styles.note}>Filling it uses your starred plays, plays you drew, what has worked, and what each play is good for. You can change any of it.</p>
              </section>
            ) : (
              <>
                <div className={styles.tools}>
                  {isEditing ? (
                    <>
                      <input
                        className={styles.name}
                        aria-label="Who the sheet is for"
                        placeholder="Who’s it for? Like: vs Eagles"
                        maxLength={40}
                        value={sheet.name ?? ''}
                        onChange={(event) => setFailed(!save({ ...sheet, name: event.target.value || undefined }))}
                      />
                      {hasGaps && (
                        <button type="button" className={ui.button} onClick={fill}>
                          <Wand2 size={17} aria-hidden /> Fill the empty ones
                        </button>
                      )}
                      {isFilled && (
                        <button type="button" className={ui.button} onClick={() => window.confirm(`Take every play off the ${side} sheet?`) && change(NO_CALLS)}>
                          Clear
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button type="button" className={ui.button} onClick={() => setPrinting('sheet')}>
                        <Printer size={17} aria-hidden /> Print sheet
                      </button>
                      <button type="button" className={ui.button} onClick={() => setPrinting('wrist')}>
                        <Printer size={17} aria-hidden /> Print wristbands
                      </button>
                      {canCompare && (
                        <button type="button" className={ui.button} onClick={() => go({ view: 'answers' })}>
                          <Scale size={17} aria-hidden /> What beats what
                        </button>
                      )}
                    </>
                  )}
                </div>
                <div className={styles.sheet}>
                  {sections.map((info) =>
                    isEditing || (calls.sections[info.section] ?? []).length > 0 ? (
                      <SheetPart
                        key={info.section}
                        info={info}
                        calls={calls}
                        plays={plays}
                        results={results}
                        isNow={info.section === current}
                        isEditing={isEditing}
                        logTo={(playId) => {
                          const to = new URLSearchParams(game)
                          to.set('side', side)
                          to.set('log', playId)
                          return `/game-day?${to}`
                        }}
                        onChange={change}
                        onAdd={() => setPicking(info.section)}
                      />
                    ) : null,
                  )}
                </div>
              </>
            )}
          </>
        )}
      </main>
      {picking && (
        <PickPlays
          info={sections.find(({ section }) => section === picking)!}
          plays={plays.filter(({ category }) => category === side)}
          calls={calls}
          first={[...starred, ...drafts.map((draft) => draft.id)]}
          failed={failed}
          onToggle={(playId) => change((calls.sections[picking] ?? []).includes(playId) ? removeCall(calls, picking, playId) : addCall(calls, picking, playId))}
          onClose={() => setPicking(undefined)}
        />
      )}
      {isFilled && !isAnswers && !printing && <SheetPrint paper="sheet" name={sheet.name} halves={halves} plays={plays} />}
      {printing && <PrintWindow paper={printing} name={sheet.name} halves={halves} plays={plays} onPaper={setPrinting} onClose={() => setPrinting(undefined)} />}
    </>
  )
}
