import { Target } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Page } from '../../data/book'
import { matchupsOf } from '../../data/plays'
import { canPractice } from '../../engine/drill'
import { factsOf, playersToWatch, situationNames } from '../../engine/facts'
import { jobsOf, positionName } from '../../engine/jobs'
import { recordOf } from '../../engine/results'
import { useLeague } from '../../store/league'
import { useMyPosition } from '../../store/myPosition'
import { useResults } from '../../store/results'
import type { Play } from '../../types/play'
import { Explain } from '../Explain/Explain'
import styles from './PlaySheet.module.css'

// The printed side of a page: what the play is, how it works, and everyone's job on it.
// `children` go after the jobs.
export function PlaySheet({ page, children }: { page: Page; children?: ReactNode }) {
  const { play, number } = page
  const { mine, pick } = useMyPosition()
  const { beats, losesTo } = matchupsOf(play)
  const { tries, wins, averageYards } = recordOf(
    play.id,
    useResults((state) => state.results),
  )
  const situations = situationNames(useLeague((state) => state.league.firstDown))
  const jobs = jobsOf(play)
  const teammates = jobs.flatMap((job) => job.players)
  const watched = playersToWatch(play)
  const isMine = (player: { id: string; label: string }) =>
    player.id === mine?.id && player.label === mine.label
  const studying = teammates.some(isMine)

  const role = play.passTo
    ? { id: play.passTo, name: 'Gets the pass' }
    : play.hotReceiver
    ? { id: play.hotReceiver, name: 'Hot route' }
    : { id: play.ballCarrier, name: 'Ball carrier' }

  return (
    <article className={styles.sheet} aria-label={`${play.name}, page ${number}`}>
      {play.description && <p className={styles.description}>{play.description}</p>}

      <dl className={styles.facts}>
        {factsOf(play).map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        {tries > 0 && (
          <>
            <div>
              <dt>Worked</dt>
              <dd>
                {wins} of {tries}
              </dd>
            </div>
            <div>
              <dt>Average</dt>
              <dd>{averageYards.toFixed(1).replace('-', '−')} yd</dd>
            </div>
          </>
        )}
      </dl>

      <Explain play={play} />

      <div className={styles.jobsHeader}>
        <h2>Assignments</h2>
        {studying && (
          <button type="button" className={styles.everyone} onClick={() => pick()}>
            Show everyone
          </button>
        )}
      </div>
      <ul className={styles.jobs}>
        {jobs.map(({ players, text }) => (
          <li
            key={players[0].id}
            className={studying && !players.some(isMine) ? styles.quiet : undefined}
          >
            <span className={styles.badges}>
              {players.map((player) => (
                <button
                  key={player.id}
                  type="button"
                  className={`${styles.badge} ${watched.has(player.id) ? styles.watch : ''}`}
                  aria-label={positionName(player, teammates)}
                  aria-pressed={isMine(player)}
                  onClick={() => pick(isMine(player) ? undefined : player)}
                >
                  {player.label}
                </button>
              ))}
            </span>
            <span className={styles.job}>
              {players.some(({ id }) => id === role.id) && <strong>{role.name}. </strong>}
              {text}
            </span>
          </li>
        ))}
      </ul>

      {children}

      {canPractice(play) && (
        <Link className={styles.practice} to={`/train?play=${play.id}`}>
          <Target size={18} aria-hidden /> Practice this play
        </Link>
      )}

      <footer className={styles.notes}>
        {play.goodOn && (
          <p>Good on {play.goodOn.map((situation) => situations[situation]).join(', ')}</p>
        )}
        {beats && (
          <p>
            Beats <Link to={`/plays/${beats.id}`}>{beats.name}</Link>{' '}
            <Watch play={play} against={beats} />
          </p>
        )}
        {losesTo && (
          <p>
            Loses to <Link to={`/plays/${losesTo.id}`}>{losesTo.name}</Link>{' '}
            <Watch play={play} against={losesTo} />
          </p>
        )}
        <p className={styles.number}>{number}</p>
      </footer>
    </article>
  )
}

// Runs the two plays against each other on the field.
function Watch({ play, against }: { play: Play; against: Play }) {
  return (
    <Link
      className={styles.watchLink}
      to={`/plays/${play.id}?vs=${against.id}`}
      state={{ picked: true }}
      replace
      aria-label={`Watch it against ${against.name}`}
    >
      Watch
    </Link>
  )
}
