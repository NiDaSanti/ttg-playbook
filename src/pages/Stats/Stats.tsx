import { ArrowLeft, UserPlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import ui from '../../components/ui/ui.module.css'
import { gameName, lineOf, scorebookOf, type Scorebook, type StatLine } from '../../engine/playerStats'
import { useGames } from '../../store/games'
import { useLeague } from '../../store/league'
import { useResults } from '../../store/results'
import { sheetIdOf } from '../../store/sheets'
import { useTeammates } from '../../store/teammates'
import { useTracking, type Part } from '../../store/tracking'
import styles from './Stats.module.css'

const PART_NAMES: Record<Part, string> = { passing: 'Passing', running: 'Running', catching: 'Catching', defense: 'Defense' }
const PARTS = Object.keys(PART_NAMES) as Part[]

type Column = { name: string; about: string; value: (line: StatLine) => number | string }

const minus = (n: number | string) => String(n).replace('-', '−')
// A dash when there's nothing to divide by. That isn't the same as zero.
const per = (total: number, tries: number) => (tries === 0 ? '–' : (total / tries).toFixed(1))

const wasIn: Record<Part, (line: StatLine) => boolean> = {
  passing: ({ throws, sacked }) => throws + sacked > 0,
  running: ({ runs }) => runs > 0,
  catching: ({ targets }) => targets > 0,
  defense: ({ stops, interceptions, brokenUp, recovered }) => stops + interceptions + brokenUp + recovered > 0,
}

function columnsOf(part: Part, { hasSacks, hasFumbles, stop }: Scorebook): Column[] {
  if (part === 'passing') {
    return [
      { name: 'Caught', about: 'Passes caught, out of passes thrown', value: ({ completions, throws }) => `${completions}/${throws}` },
      { name: '%', about: 'Percent caught', value: ({ completions, throws }) => (throws === 0 ? '–' : Math.round((100 * completions) / throws)) },
      { name: 'Yards', about: 'Passing yards', value: ({ passYards }) => passYards },
      { name: 'Per throw', about: 'Yards per throw', value: ({ passYards, throws }) => per(passYards, throws) },
      { name: 'TD', about: 'Passing touchdowns', value: ({ passTouchdowns }) => passTouchdowns },
      { name: 'INT', about: 'Interceptions thrown', value: ({ picked }) => picked },
      ...(hasSacks ? [{ name: 'Sacked', about: 'Times sacked', value: ({ sacked }: StatLine) => sacked }] : []),
    ]
  }
  if (part === 'running') {
    return [
      { name: 'Runs', about: 'Times they ran it', value: ({ runs }) => runs },
      { name: 'Yards', about: 'Running yards', value: ({ runYards }) => runYards },
      { name: 'Per run', about: 'Yards per run', value: ({ runYards, runs }) => per(runYards, runs) },
      { name: 'Long', about: 'Longest run', value: ({ longRun }) => longRun },
      { name: 'TD', about: 'Running touchdowns', value: ({ runTouchdowns }) => runTouchdowns },
      ...(hasFumbles ? [{ name: 'Fumbles', about: 'All fumbles lost', value: ({ fumbles }: StatLine) => fumbles }] : []),
    ]
  }
  if (part === 'catching') {
    return [
      { name: 'Catches', about: 'Passes caught', value: ({ catches }) => catches },
      { name: 'Thrown to', about: 'Times thrown to', value: ({ targets }) => targets },
      { name: 'Yards', about: 'Catching yards', value: ({ catchYards }) => catchYards },
      { name: 'Per catch', about: 'Yards per catch', value: ({ catchYards, catches }) => per(catchYards, catches) },
      { name: 'Long', about: 'Longest catch', value: ({ longCatch }) => longCatch },
      { name: 'TD', about: 'Touchdown catches', value: ({ catchTouchdowns }) => catchTouchdowns },
    ]
  }
  return [
    { name: stop.many, about: `${stop.many}, alone or shared`, value: ({ stops }) => stops },
    ...(hasSacks ? [{ name: 'Sacks', about: 'Sacks. A shared one is half', value: ({ sacks }: StatLine) => sacks }] : []),
    { name: 'INT', about: 'Interceptions', value: ({ interceptions }) => interceptions },
    { name: 'Broken up', about: 'Passes broken up', value: ({ brokenUp }) => brokenUp },
    ...(hasFumbles ? [{ name: 'Fumbles', about: 'Fumbles recovered', value: ({ recovered }: StatLine) => recovered }] : []),
  ]
}

type Row = { id: string; name: string; line: StatLine }

// What the players did in games: everyone in a game or all of them, or one player game by game.
export function Stats() {
  const teammates = useTeammates((state) => state.teammates)
  const all = useResults((state) => state.results)
  const allGames = useGames((state) => state.games)
  const sheet = sheetIdOf(useLeague((state) => state.league))
  const { tracking, change } = useTracking()
  const [params, setParams] = useSearchParams()
  const [failed, setFailed] = useState(false)

  const book = scorebookOf(sheet)
  const games = allGames.filter((game) => game.sheet === sheet).sort((a, b) => b.at.localeCompare(a.at))
  const ids = new Set(games.map(({ id }) => id))
  const results = all.filter(({ gameId }) => gameId !== undefined && ids.has(gameId))
  const player = teammates.find(({ id }) => id === params.get('player'))
  const game = player ? undefined : games.find(({ id }) => id === params.get('game'))
  const parts = PARTS.filter((part) => part !== 'running' || book.hasRuns)

  const rows: Row[] = player
    ? games.map((one) => ({ id: one.id, name: gameName(one), line: lineOf(results.filter(({ gameId }) => gameId === one.id), player.id, book) }))
    : teammates.map(({ id, name }) => ({ id, name, line: lineOf(game ? results.filter(({ gameId }) => gameId === game.id) : results, id, book) }))
  const total = player && lineOf(results, player.id, book)
  const tables = parts.filter((part) => tracking[part] && rows.some(({ line }) => wasIn[part](line)))

  return (
    <>
      <PageHeader
        start={
          <Link className={ui.iconButton} to="/game-day" aria-label="Back to Game Day">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Player stats"
        subtitle={player ? `${player.name}, game by game` : game ? gameName(game) : 'All games'}
      >
        <Link className={ui.button} to="/train/report">
          <UserPlus size={18} aria-hidden /> Players
        </Link>
      </PageHeader>
      <main className={styles.page}>
        <div className={styles.picks}>
          <label>
            Player
            <select value={player?.id ?? ''} onChange={(event) => setParams(event.target.value ? { player: event.target.value } : {}, { replace: true })}>
              <option value="">Everyone</option>
              {teammates.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {!player && (
            <label>
              Game
              <select value={game?.id ?? ''} onChange={(event) => setParams(event.target.value ? { game: event.target.value } : {}, { replace: true })}>
                <option value="">All games</option>
                {games.map((one) => (
                  <option key={one.id} value={one.id}>
                    {gameName(one)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {teammates.length === 0 ? (
          <Empty>
            <Link to="/train/report">Add your players</Link> first. Then Game Day asks who had the ball and who made the stop, and it adds up here.
          </Empty>
        ) : tables.length === 0 ? (
          <Empty>
            Nothing here yet. Log a play in <Link to="/game-day">Game Day</Link> and tap who did it.
          </Empty>
        ) : (
          tables.map((part) => (
            <Table
              key={part}
              title={PART_NAMES[part]}
              first={player ? 'Game' : 'Player'}
              columns={columnsOf(part, book)}
              rows={rows.filter(({ line }) => wasIn[part](line))}
              total={total}
              onPick={player ? undefined : (id) => setParams({ player: id })}
            />
          ))
        )}

        <section className={styles.panel} aria-labelledby="track">
          <h2 id="track">What to track</h2>
          <p>Game Day only asks about what’s on. Turning one off hides its stats and doesn’t delete them.</p>
          <div className={styles.parts}>
            {parts.map((part) => (
              <button key={part} type="button" className={ui.button} aria-pressed={tracking[part]} onClick={() => setFailed(!change({ [part]: !tracking[part] }))}>
                {PART_NAMES[part]}
              </button>
            ))}
          </div>
          {failed && <p role="alert">Your browser wouldn’t save that. Its storage may be full or turned off.</p>}
        </section>
        <p className={styles.note}>
          Only plays logged with a player count, so these may not match an official scorebook. They stay on this device, and only for the kind of football
          picked in Settings.
        </p>
      </main>
    </>
  )
}

const Empty = ({ children }: { children: ReactNode }) => <p className={styles.empty}>{children}</p>

type TableProps = { title: string; first: string; columns: Column[]; rows: Row[]; total?: StatLine; onPick?: (id: string) => void }

function Table({ title, first, columns, rows, total, onPick }: TableProps) {
  const cells = (line: StatLine) => columns.map(({ name, value }) => <td key={name}>{minus(value(line))}</td>)
  return (
    <section className={styles.panel} aria-label={title}>
      <h2>{title}</h2>
      <div className={styles.scroll} role="region" aria-label={`${title} table`} tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">{first}</th>
              {columns.map(({ name, about }) => (
                <th key={name} scope="col">
                  <abbr title={about}>{name}</abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, name, line }) => (
              <tr key={id}>
                <th scope="row">
                  {onPick ? (
                    <button type="button" onClick={() => onPick(id)}>
                      {name}
                    </button>
                  ) : (
                    name
                  )}
                </th>
                {cells(line)}
              </tr>
            ))}
          </tbody>
          {total && rows.length > 1 && (
            <tfoot>
              <tr>
                <th scope="row">All games</th>
                {cells(total)}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  )
}
