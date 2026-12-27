import { ClipboardList, Plus, Timer } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayCard } from '../../components/PlayCard/PlayCard'
import { SideTabs } from '../../components/SideTabs/SideTabs'
import ui from '../../components/ui/ui.module.css'
import { bookOf } from '../../data/book'
import { draftToPlay } from '../../engine/draft'
import { SITUATIONS } from '../../engine/facts'
import { useCustomPlays } from '../../store/customPlays'
import { situationSchema, type Play, type Side } from '../../types/play'
import styles from './PlayList.module.css'

const SIDES: { side: Side; title: string }[] = [
  { side: 'offense', title: 'Offense' },
  { side: 'defense', title: 'Defense' },
]

export function PlayList() {
  const drafts = useCustomPlays((state) => state.drafts)
  const customPlays = useMemo(() => drafts.map(draftToPlay), [drafts])
  // Phones show one side at a time. The side and the down picked are in the
  // address, so Back returns to them.
  const [params, setParams] = useSearchParams()
  const active: Side = params.get('side') === 'defense' ? 'defense' : 'offense'
  const when = situationSchema.safeParse(params.get('when')).data

  function change(key: 'side' | 'when', value: string) {
    setParams(
      (current) => {
        if (value) current.set(key, value)
        else current.delete(key)
        return current
      },
      { replace: true },
    )
  }

  const { sections, pages } = useMemo(() => bookOf(customPlays), [customPlays])
  const pageOf = new Map(pages.map(({ play, number }) => [play.id, number]))

  const sides = SIDES.map(({ side, title }) => {
    const suits = (play: Play) => !when || play.goodOn?.includes(when)
    const filled = sections
      .filter((section) => section.side === side)
      // A coach's own plays come first here, though they're at the back of the book.
      .sort((a, b) => Number(b.id.startsWith('my-')) - Number(a.id.startsWith('my-')))
      .map((section) => ({ title: section.title, plays: section.plays.filter(suits) }))
      .filter((group) => group.plays.length > 0)
    const total = filled.reduce((sum, group) => sum + group.plays.length, 0)
    return { side, title, groups: filled, total }
  })

  const tabs = (
    <SideTabs
      label="Side of the ball"
      active={active}
      onChange={(side) => change('side', side)}
      tabs={sides.map(({ side, title, total }) => ({
        side,
        title: (
          <>
            {title} <span className={styles.count}>{total}</span>
          </>
        ),
      }))}
    />
  )

  const situations = Object.entries(SITUATIONS)
  // A menu on phones, buttons where there's room.
  const menu = (
    <select
      className={styles.menu}
      aria-label="Down"
      value={when ?? ''}
      onChange={(event) => change('when', event.target.value)}
    >
      <option value="">Every down</option>
      {situations.map(([value, title]) => (
        <option key={value} value={value}>
          {title}
        </option>
      ))}
    </select>
  )

  return (
    <>
      <PageHeader
        title={<span className={styles.brand}>T.T.G</span>}
        subtitle="Trained To Go"
        info={
          <div className={styles.headerTools}>
            {tabs}
            {menu}
          </div>
        }
      >
        <Link className={ui.button} to={`/game-day?side=${active}`} aria-label="Game day">
          <Timer size={18} aria-hidden /> <span className={styles.wide}>Game day</span>
        </Link>
        <Link className={ui.button} to={`/call-sheet?side=${active}`} aria-label="Call sheet">
          <ClipboardList size={18} aria-hidden /> <span className={styles.wide}>Call sheet</span>
        </Link>
        <Link className={`${ui.button} ${ui.primary}`} to="/plays/new" aria-label="New play">
          <Plus size={18} aria-hidden /> <span className={styles.wide}>New play</span>
        </Link>
      </PageHeader>
      <main className={styles.page}>
        {/* On wider screens the tabs are in the header, or not needed. */}
        <div className={styles.topTabs}>
          {tabs}
          {menu}
        </div>
        <div className={styles.downs} role="group" aria-label="Down">
          {[['', 'Every down'], ...situations].map(([value, title]) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === (when ?? '')}
              onClick={() => change('when', value)}
            >
              {title}
            </button>
          ))}
        </div>
        {sides.map(({ side, title, groups, total }) => (
          <section
            key={side}
            className={`${styles.side} ${side === active ? '' : styles.inactive}`}
            aria-label={title}
          >
            <h2 className={styles.sideTitle}>
              {title} <span className={styles.count}>{total}</span>
            </h2>
            {groups.map((group) => (
              <Group key={group.title} title={group.title} plays={group.plays} pageOf={pageOf} />
            ))}
          </section>
        ))}
      </main>
    </>
  )
}

type GroupProps = { title: string; plays: Play[]; pageOf: Map<string, number> }

function Group({ title, plays, pageOf }: GroupProps) {
  return (
    <div className={styles.group}>
      <h3 className={styles.groupTitle}>
        {title} <span className={styles.count}>{plays.length}</span>
      </h3>
      <div className={styles.grid}>
        {plays.map((play) => (
          <PlayCard key={play.id} play={play} page={pageOf.get(play.id) ?? 0} />
        ))}
      </div>
    </div>
  )
}
