import { ArrowLeft } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayDiagram } from '../../components/PlayDiagram/PlayDiagram'
import { SideTabs } from '../../components/SideTabs/SideTabs'
import ui from '../../components/ui/ui.module.css'
import { matchupsOf, plays } from '../../data/plays'
import { summaryOf } from '../../engine/facts'
import { ELEVEN } from '../../engine/league'
import { useLeague } from '../../store/league'
import type { Play, Side } from '../../types/play'
import styles from './CallSheet.module.css'

// For every play the other team can run: what to call, and what to stay out of.
export function CallSheet() {
  const [params, setParams] = useSearchParams()
  const side: Side = params.get('side') === 'defense' ? 'defense' : 'offense'
  const hasPlays = useLeague((state) => state.league.playersPerSide === ELEVEN)
  const shown = hasPlays ? plays.filter((play) => play.category !== side) : []

  const tabs = (
    <SideTabs
      label="Your side of the ball"
      active={side}
      onChange={(next) => setParams({ side: next }, { replace: true })}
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
          <Link className={ui.iconButton} to={`/game-day?side=${side}`} aria-label="Game Day">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Call Sheet"
        subtitle="What beats what"
        info={tabs}
      />
      <main className={styles.page}>
        <div className={styles.topTabs}>{tabs}</div>
        {!hasPlays && (
          <p className={styles.empty}>
            The Call Sheet covers 20 of our 11-player plays. For the rest, use{' '}
            <Link to="/game-day">Game Day</Link>, which learns from your results.
          </p>
        )}
        <ul className={styles.sheet}>
          {shown.map((play) => (
            <Matchup key={play.id} play={play} />
          ))}
        </ul>
      </main>
    </>
  )
}

function Matchup({ play }: { play: Play }) {
  const { beats, losesTo } = matchupsOf(play)
  return (
    <li className={styles.matchup}>
      <div className={styles.them}>
        <PlayDiagram play={play} />
      </div>
      <div className={styles.text}>
        <p className={styles.label}>
          They {play.category === 'defense' ? 'show' : 'run'}
        </p>
        <h2 className={styles.name}>
          <Link to={`/plays/${play.id}`}>{play.name}</Link>
        </h2>
        <p className={styles.summary}>{summaryOf(play)}</p>
      </div>
      <div className={styles.answers}>
        {losesTo && (
          <Link className={styles.call} to={`/plays/${losesTo.id}`}>
            <span>Call</span> <strong>{losesTo.name}</strong>
          </Link>
        )}
        {beats && (
          <Link className={styles.avoid} to={`/plays/${beats.id}`}>
            <span>Avoid</span> <strong>{beats.name}</strong>
          </Link>
        )}
      </div>
    </li>
  )
}
