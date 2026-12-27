import { Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayCard } from '../../components/PlayCard/PlayCard'
import ui from '../../components/ui/ui.module.css'
import { plays } from '../../data/plays'
import { draftToPlay } from '../../engine/draft'
import { useCustomPlays } from '../../store/customPlays'
import type { Play, PlayKind, Side } from '../../types/play'
import styles from './PlayList.module.css'

const SIDES: { side: Side; title: string; groups: { kind: PlayKind; title: string }[] }[] = [
  {
    side: 'offense',
    title: 'Offense',
    groups: [
      { kind: 'run', title: 'Runs' },
      { kind: 'play-action', title: 'Play Action' },
      { kind: 'pass', title: 'Passes' },
    ],
  },
  {
    side: 'defense',
    title: 'Defense',
    groups: [
      { kind: 'blitz', title: 'Blitzes' },
      { kind: 'front', title: 'Fronts' },
      { kind: 'coverage', title: 'Coverages' },
    ],
  },
]

export function PlayList() {
  const drafts = useCustomPlays((state) => state.drafts)
  const customPlays = useMemo(() => drafts.map(draftToPlay), [drafts])
  // Phones show one side at a time. It's in the address, so Back returns to it.
  const [params, setParams] = useSearchParams()
  const active: Side = params.get('side') === 'defense' ? 'defense' : 'offense'

  const sides = SIDES.map(({ side, title, groups }) => {
    const mine = customPlays.filter((play) => play.category === side)
    const filled = [
      { title: 'My Plays', plays: mine },
      ...groups.map((group) => ({
        title: group.title,
        plays: plays.filter((play) => play.kind === group.kind),
      })),
    ].filter((group) => group.plays.length > 0)
    const total = filled.reduce((sum, group) => sum + group.plays.length, 0)
    return { side, title, groups: filled, total }
  })

  const tabs = (
    <div className={styles.tabs} role="group" aria-label="Side of the ball">
      {sides.map(({ side, title, total }) => (
        <button
          key={side}
          type="button"
          aria-pressed={side === active}
          onClick={() => setParams({ side }, { replace: true })}
        >
          {title} <span className={styles.count}>{total}</span>
        </button>
      ))}
    </div>
  )

  return (
    <>
      <PageHeader title="T.T.G" subtitle="Trained To Go" info={tabs}>
        <Link className={`${ui.button} ${ui.primary}`} to="/plays/new">
          <Plus size={18} aria-hidden /> New play
        </Link>
      </PageHeader>
      <main className={styles.page}>
        {/* On wider screens the tabs are in the header, or not needed. */}
        <div className={styles.topTabs}>{tabs}</div>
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
              <Group key={group.title} title={group.title} plays={group.plays} />
            ))}
          </section>
        ))}
      </main>
    </>
  )
}

function Group({ title, plays }: { title: string; plays: Play[] }) {
  return (
    <div className={styles.group}>
      <h3 className={styles.groupTitle}>
        {title} <span className={styles.count}>{plays.length}</span>
      </h3>
      <div className={styles.grid}>
        {plays.map((play) => (
          <PlayCard key={play.id} play={play} />
        ))}
      </div>
    </div>
  )
}
