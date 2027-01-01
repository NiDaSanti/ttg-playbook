import { ChevronRight, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import ui from '../../components/ui/ui.module.css'
import { drivesOf, pointsOf, recapOf, type Drive, type Entry, type Tried } from '../../engine/gameLog'
import type { GameRules } from '../../engine/gameRules'
import type { Side } from '../../types/play'
import styles from './GameActions.module.css'

const MOST = 4
// A play called this often has shown what it is.
const ENOUGH = 2

const average = ({ yards, tries }: Tried) => (tries === 0 ? '–' : (yards / tries).toFixed(1).replace('-', '−'))

type RecapProps = {
  log: Entry[]
  rules: GameRules
  title: string
  them: string
  isRunPlay: (id: string) => boolean
  nameOf: (id: string) => string | undefined
  describe: (entry: Entry) => { title: string; text: string }
  onRemove: (entry: Entry) => void
  onNew: () => void
}

// How the game is going, for a timeout or halftime: what works, what doesn't, and every drive.
export function Recap({ log, rules, title, them, isRunPlay, nameOf, describe, onRemove, onNew }: RecapProps) {
  const drives = drivesOf(log, rules).reverse()
  return (
    <div className={styles.recap}>
      <div className={styles.top}>
        <h2>{title}</h2>
        <Link className={ui.button} to="/stats">
          Player stats
        </Link>
        <button type="button" className={ui.button} disabled={log.length === 0} onClick={onNew}>
          <Plus size={17} aria-hidden /> New game
        </button>
      </div>
      <div className={styles.sides}>
        {(['offense', 'defense'] as const).map((side) => (
          <SideCard key={side} side={side} log={log} isRunPlay={isRunPlay} nameOf={nameOf} />
        ))}
      </div>
      <section className={styles.card} aria-label="Drives">
        <h3>Every drive</h3>
        {drives.length === 0 && <p>Nothing yet. It fills in as you log plays.</p>}
        {drives.map((drive, i) => (
          <details key={drive.entries[0].id} className={styles.drive} open={i === 0}>
            <summary>
              <ChevronRight size={18} aria-hidden />
              <b>{drive.side === 'offense' ? 'Us' : them}</b>
              <span>{aboutDrive(drive)}</span>
              <strong>{pointsIn(drive, them)}</strong>
            </summary>
            <ol>
              {drive.entries.map((entry) => {
                const { title: name, text } = describe(entry)
                return (
                  <li key={entry.id}>
                    <span>
                      {name}
                      <small>{text}</small>
                    </span>
                    <button type="button" className={ui.iconButton} aria-label={`Delete ${name}`} onClick={() => onRemove(entry)}>
                      <Trash2 size={17} aria-hidden />
                    </button>
                  </li>
                )
              })}
            </ol>
          </details>
        ))}
      </section>
    </div>
  )
}

const aboutDrive = ({ plays, yards }: Drive) => `${plays} ${plays === 1 ? 'play' : 'plays'}, ${String(yards).replace('-', '−')} yards`

function pointsIn({ entries }: Drive, them: string): string {
  const points = { us: 0, them: 0 }
  for (const entry of entries) {
    const got = pointsOf(entry)
    if (got) points[got.team] += got.points
  }
  return [points.us !== 0 && `Us ${signed(points.us)}`, points.them !== 0 && `${them} ${signed(points.them)}`].filter(Boolean).join(', ')
}
const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`)

function SideCard({ side, log, isRunPlay, nameOf }: { side: Side } & Pick<RecapProps, 'log' | 'isRunPlay' | 'nameOf'>) {
  const { all, runs, passes, late, calls, looks } = recapOf(log, side, isRunPlay)
  const isOurs = side === 'offense'
  const working = calls.filter(({ tries, worked }) => tries >= ENOUGH && worked * 2 >= tries).slice(0, MOST)
  const failing = calls.filter(({ tries, worked }) => tries >= ENOUGH && worked * 2 < tries).reverse().slice(0, MOST)
  const list = (title: string, items: typeof calls) =>
    items.length > 0 && (
      <>
        <h4>{title}</h4>
        <ul>
          {items.map((call) => (
            <li key={call.id}>
              <span>{call.name}</span>
              <span>
                {call.worked} of {call.tries}, {average(call)} yd each
              </span>
            </li>
          ))}
        </ul>
      </>
    )
  return (
    <section className={styles.card} aria-label={isOurs ? 'Our offense' : 'Our defense'}>
      <h3>{isOurs ? 'Our offense' : 'Our defense'}</h3>
      {all.tries === 0 ? (
        <p>No plays yet.</p>
      ) : (
        <>
          <dl className={styles.tiles}>
            <div>
              <dt>{isOurs ? 'yards a play' : 'yards a play given up'}</dt>
              <dd>{average(all)}</dd>
            </div>
            <div>
              <dt>calls worked</dt>
              <dd>
                {all.worked}/{all.tries}
              </dd>
            </div>
            {isOurs && runs.tries > 0 && (
              <div>
                <dt>yards a run</dt>
                <dd>{average(runs)}</dd>
              </div>
            )}
            {isOurs && passes.tries > 0 && (
              <div>
                <dt>yards a pass</dt>
                <dd>{average(passes)}</dd>
              </div>
            )}
            {late.tries > 0 && (
              <div>
                <dt>{isOurs ? '3rd and 4th downs made' : '3rd and 4th downs stopped'}</dt>
                <dd>
                  {isOurs ? late.made : late.tries - late.made}/{late.tries}
                </dd>
              </div>
            )}
          </dl>
          {list('Working', working)}
          {list('Not working', failing)}
          {looks.length > 0 && (
            <>
              <h4>{isOurs ? 'What they show' : 'What they run'}</h4>
              <ul>
                {looks.slice(0, MOST).map(({ id, times }) => (
                  <li key={id}>
                    <span>{nameOf(id) ?? 'A deleted play'}</span>
                    <span>
                      {times} of {all.tries}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  )
}
