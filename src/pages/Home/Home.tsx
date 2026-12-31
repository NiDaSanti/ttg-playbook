import { Plus, Timer, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { backend } from '../../account/backend'
import { AppIcon } from '../../components/AppIcon/AppIcon'
import { PLACES, SETTINGS } from '../../components/AppIcon/apps'
import { Hologram } from '../../components/Hologram/Hologram'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayDiagram } from '../../components/PlayDiagram/PlayDiagram'
import { Window } from '../../components/Window/Window'
import ui from '../../components/ui/ui.module.css'
import { CATEGORIES, bookOf, isOwn, type Section } from '../../data/book'
import { draftToPlay } from '../../engine/draft'
import { situationNames } from '../../engine/facts'
import { MIN_RESULTS, downName, worked } from '../../engine/results'
import { bestCalls, byDown, countFor, tally, type Tally } from '../../engine/stats'
import { useAccount } from '../../store/account'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import { useResults } from '../../store/results'
import { useTheme } from '../../store/theme'
import type { Play, Side, Situation } from '../../types/play'
import type { Result } from '../../types/result'
import styles from './Home.module.css'

const BEST = 5
const LATEST = 5

const signed = (n: number) => n.toFixed(1).replace('-', '−')
const percent = ({ wins, tries }: Tally) => `${Math.round((wins / tries) * 100)}%`

// Where a coach starts: how the team is doing, and the way into the playbook.
export function Home() {
  const drafts = useCustomPlays((state) => state.drafts)
  const { playersPerSide, firstDown, format } = useLeague((state) => state.league)
  const all = useResults((state) => state.results)
  const look = useTheme((state) => state.look)
  const account = useAccount((state) => state.account)
  const [today] = useState(() => Math.floor(Date.now() / 86_400_000))

  const { sections, pages } = useMemo(
    () => bookOf(drafts.map(draftToPlay), playersPerSide, format),
    [drafts, playersPerSide, format],
  )
  const plays = pages.map(({ play }) => play)
  // A different pass every day, drawn in light on the Future look's front page.
  const passes = plays.filter(({ kind }) => kind === 'pass')
  const featured = passes[today % passes.length]

  // Where a signed-in coach left off.
  const latest = account && drafts.reduce<(typeof drafts)[number] | undefined>((a, b) => (a && (a.savedAt ?? '') > (b.savedAt ?? '') ? a : b), undefined)

  const results = all.filter(({ teamSize }) => teamSize === playersPerSide)
  const offense = results.filter(({ side }) => side === 'offense')
  const defense = results.filter(({ side }) => side === 'defense')

  return (
    <>
      <PageHeader title="T.T.G Playbook" subtitle={`${account?.team ? `${account.team}, ` : ''}${playersPerSide}-player, 1st & ${firstDown}`}>
        <Link className={`${ui.button} ${ui.primary}`} to="/plays/new" aria-label="New play">
          <Plus size={18} aria-hidden /> <span className={styles.wide}>New play</span>
        </Link>
        <Link className={ui.button} to="/game-day" aria-label="Game day">
          <Timer size={18} aria-hidden /> <span className={styles.wide}>Game day</span>
        </Link>
        {backend && !account && (
          <Link className={ui.button} to="/sign-in" aria-label="Sign in">
            <UserRound size={18} aria-hidden /> <span className={styles.wide}>Sign in</span>
          </Link>
        )}
      </PageHeader>
      <main className={styles.desktop}>
        <nav className={styles.icons} aria-label="Desktop">
          {[...PLACES, SETTINGS].map((app) => (
            <Link key={app.to} to={app.to}>
              <AppIcon app={app} size={52} />
              <span>{app.name}</span>
            </Link>
          ))}
        </nav>

        <Window title="Welcome" className={styles.welcome}>
          <div className={`night ${styles.hero}`}>
            {look === 'future' && featured && <Hologram play={featured} className={styles.hologram} />}
            <p className={styles.slogan}>
              Trained <span>To Go</span>
            </p>
            <p className={styles.pitch}>Draw it, run it, and see who comes open before you call it.</p>
            <div className={styles.heroButtons}>
              {latest && (
                <Link className={`${ui.button} ${ui.primary}`} to={`/plays/${latest.id}/edit`}>
                  Continue {latest.name}
                </Link>
              )}
              <Link className={`${ui.button} ${latest ? '' : ui.primary}`} to="/plays/new">
                Draw a play
              </Link>
              <Link className={ui.button} to="/plays">
                Open the playbook
              </Link>
              <Link className={ui.button} to="/train">
                Practice
              </Link>
            </div>
            {look === 'future' && featured && (
              <Link className={styles.featured} to={`/plays/${featured.id}`}>
                Play of the day <strong>{featured.name}</strong>
              </Link>
            )}
          </div>
        </Window>

        <Window title="Team results" note={calls(results.length)} className={styles.team}>
          <dl className={`night ${styles.tiles}`}>
            <RateTile label="Offense calls that worked" stats={tally(offense)} />
            <RateTile label="Defense calls that worked" stats={tally(defense)} />
            <YardsTile label="Yards gained a play" stats={tally(offense)} />
            <YardsTile label="Yards allowed a play" stats={tally(defense)} />
          </dl>
        </Window>

        <Window title="Playbook" note={`${plays.length} plays`} className={styles.book}>
          <div className={styles.doors}>
            {CATEGORIES.map(({ category, title }) => (
              <Door
                key={category}
                to={`/plays?side=${category}`}
                title={title}
                sections={sections.filter((section) => section.category === category)}
                empty="Draw kicks and returns"
              />
            ))}
            <Door
              to="/plays?side=mine"
              title="My Plays"
              sections={sections.filter(isOwn)}
              empty="Draw your own"
            />
          </div>
        </Window>

        <div className={styles.panels}>
          {results.length === 0 ? (
            <Window title="Nothing logged yet" className={styles.panel}>
              <p className={styles.empty}>
                On Game Day, log what each call gained. This page then shows what works on each
                down, your best calls, and your latest results.
              </p>
              <Link className={`${ui.button} ${styles.start}`} to="/game-day">
                Open Game Day
              </Link>
            </Window>
          ) : (
            <>
              <Window title="What worked by down" className={styles.panel}>
                <Downs side="offense" results={offense} />
                <Downs side="defense" results={defense} />
              </Window>
              <Window title="Best calls" className={styles.panel}>
                <BestCalls plays={plays} results={results} />
              </Window>
              <Window title="Latest results" className={styles.panel}>
                <Latest results={results.slice(-LATEST).reverse()} />
              </Window>
            </>
          )}
          <Window title="Plays for each situation" className={styles.panel}>
            <Coverage plays={plays} firstDown={firstDown} />
          </Window>
        </div>
      </main>
    </>
  )
}

const calls = (count: number) => `${count} ${count === 1 ? 'call' : 'calls'} logged`

function RateTile({ label, stats }: { label: string; stats: Tally }) {
  const { tries, wins } = stats
  // A percentage of a few calls would mislead, so those show the count alone.
  const enough = tries >= MIN_RESULTS
  return (
    <div className={styles.tile}>
      <dt>{label}</dt>
      <dd>
        <strong>{tries === 0 ? '–' : enough ? percent(stats) : `${wins} of ${tries}`}</strong>
        {enough && <span>{`${wins} of ${tries}`}</span>}
      </dd>
    </div>
  )
}

function YardsTile({ label, stats }: { label: string; stats: Tally }) {
  return (
    <div className={styles.tile}>
      <dt>{label}</dt>
      <dd>
        <strong>{stats.tries === 0 ? '–' : signed(stats.averageYards)}</strong>
      </dd>
    </div>
  )
}

type DoorProps = { to: string; title: string; sections: Section[]; empty: string }

// The way into one part of the playbook.
function Door({ to, title, sections, empty }: DoorProps) {
  const count = sections.reduce((sum, section) => sum + section.plays.length, 0)
  const cover = sections[0]?.plays[0]
  return (
    <Link className={styles.door} to={to}>
      <span className={styles.doorTitle}>
        {title} <span className={styles.doorCount}>{count}</span>
      </span>
      <span className={`${styles.cover} ${cover ? '' : styles.blank}`}>
        {cover ? <PlayDiagram play={cover} /> : <Plus size={28} aria-hidden />}
      </span>
      <span className={styles.doorSections}>
        {count === 0
          ? empty
          : sections.map((section) => `${section.title} ${section.plays.length}`).join(', ')}
      </span>
    </Link>
  )
}

const DOWNS = ['1st', '2nd', '3rd', '4th']

function Downs({ side, results }: { side: Side; results: Result[] }) {
  return (
    <div className={styles.downs}>
      <h3>{side === 'offense' ? 'Offense' : 'Defense'}</h3>
      <ul>
        {byDown(results).map(({ down, tries, wins }) => (
          <li key={down}>
            <span>{DOWNS[down - 1]}</span>
            <span className={styles.bar} aria-hidden="true">
              <span style={{ width: `${tries > 0 ? (wins / tries) * 100 : 0}%` }} />
            </span>
            <span className={styles.value}>{tries > 0 ? `${wins} of ${tries}` : 'None'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function BestCalls({ plays, results }: { plays: Play[]; results: Result[] }) {
  const best = bestCalls(plays, results).slice(0, BEST)
  if (best.length === 0) {
    return <p className={styles.empty}>A play shows here once it's logged 3 times and has worked.</p>
  }
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Play</th>
          <th scope="col">Worked</th>
          <th scope="col">Yards</th>
        </tr>
      </thead>
      <tbody>
        {best.map(({ play, tries, wins, averageYards }) => (
          <tr key={play.id}>
            <th scope="row">
              <Link to={`/plays/${play.id}`}>{play.name}</Link>
            </th>
            <td>
              {wins} of {tries}
            </td>
            <td>{signed(averageYards)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Latest({ results }: { results: Result[] }) {
  return (
    <table className={`${styles.table} ${styles.latest}`}>
      <thead>
        <tr>
          <th scope="col">Play</th>
          <th scope="col">Result</th>
        </tr>
      </thead>
      <tbody>
        {results.map((result) => (
          <tr key={result.id}>
            <th scope="row">
              {result.playName}
              <span className={styles.detail}>
                {downName(result)}, {String(result.yards).replace('-', '−')} yd
              </span>
            </th>
            <td className={worked(result) ? styles.good : styles.stopped}>
              {worked(result) ? 'Worked' : 'Stopped'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Shows a coach where the playbook is thin.
function Coverage({ plays, firstDown }: { plays: Play[]; firstDown: number }) {
  const rows = Object.entries(situationNames(firstDown)) as [Situation, string][]
  if (!plays.some(({ goodOn }) => goodOn)) {
    return (
      <p className={styles.empty}>
        This counts our 11-player plays. Plays you draw don't list their best downs yet.
      </p>
    )
  }
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Situation</th>
          <th scope="col">Offense</th>
          <th scope="col">Defense</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([situation, name]) => (
          <tr key={situation}>
            <th scope="row">{name}</th>
            {(['offense', 'defense'] as const).map((side) => (
              <td key={side}>
                <Link
                  to={`/plays?side=${side}&when=${situation}`}
                  aria-label={`${name}, ${side}: ${countFor(plays, side, situation)} plays`}
                >
                  {countFor(plays, side, situation)}
                </Link>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
