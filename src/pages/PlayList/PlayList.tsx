import { ArrowLeft, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayCard } from '../../components/PlayCard/PlayCard'
import { SideTabs } from '../../components/SideTabs/SideTabs'
import ui from '../../components/ui/ui.module.css'
import { CATEGORIES, bookOf, isOwn } from '../../data/book'
import { draftToPlay } from '../../engine/draft'
import { situationNames } from '../../engine/facts'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import { categorySchema, situationSchema, type Category, type Play } from '../../types/play'
import styles from './PlayList.module.css'

type Tab = Category | 'mine'

const TABS: { side: Tab; title: string }[] = [
  ...CATEGORIES.map(({ category, title }) => ({ side: category, title })),
  { side: 'mine', title: 'My Plays' },
]

// The playbook, one part at a time.
export function PlayList() {
  const drafts = useCustomPlays((state) => state.drafts)
  const { playersPerSide, firstDown, format } = useLeague((state) => state.league)
  // The part and the down picked are in the address, so Back returns to them.
  const [params, setParams] = useSearchParams()
  const active: Tab =
    params.get('side') === 'mine'
      ? 'mine'
      : (categorySchema.safeParse(params.get('side')).data ?? 'offense')
  // A kick isn't picked by the down, so there's nothing to filter there.
  const hasDowns = active !== 'special-teams'
  const when = hasDowns ? situationSchema.safeParse(params.get('when')).data : undefined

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

  const { sections, pages } = useMemo(
    () => bookOf(drafts.map(draftToPlay), playersPerSide, format),
    [drafts, playersPerSide, format],
  )
  const pageOf = new Map(pages.map(({ play, number }) => [play.id, number]))

  const inTab = (tab: Tab) =>
    sections.filter((section) => (tab === 'mine' ? isOwn(section) : section.category === tab))
  const groups = inTab(active)
    // A coach's own plays come first here, though they're at the back of the book.
    .sort((a, b) => Number(isOwn(b)) - Number(isOwn(a)))
    .map((section) => ({
      title: section.title,
      plays: section.plays.filter((play) => !when || play.goodOn?.includes(when)),
    }))
    .filter((group) => group.plays.length > 0)

  const tabs = (
    <SideTabs
      label="Part of the playbook"
      active={active}
      onChange={(side) => change('side', side)}
      tabs={TABS.map(({ side, title }) => ({
        side,
        title: (
          <>
            {title}{' '}
            <span className={styles.count}>
              {inTab(side).reduce((sum, section) => sum + section.plays.length, 0)}
            </span>
          </>
        ),
      }))}
    />
  )

  const situations = Object.entries(situationNames(firstDown))
  // A menu on phones, buttons where there's room.
  const menu = hasDowns && (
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

  const newPlay = `/plays/new?side=${active === 'mine' ? 'offense' : active}`

  return (
    <>
      <PageHeader
        start={
          <Link className={ui.iconButton} to="/" aria-label="Dashboard">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Playbook"
        info={
          <div className={styles.headerTools}>
            {tabs}
            {menu}
          </div>
        }
      >
        <Link className={`${ui.button} ${ui.primary}`} to={newPlay} aria-label="New play">
          <Plus size={18} aria-hidden /> <span className={styles.wide}>New play</span>
        </Link>
      </PageHeader>
      <main className={styles.page}>
        {/* On a sideways phone these are in the header. */}
        <div className={styles.topTabs}>
          {tabs}
          {menu}
          {hasDowns && <div className={styles.downs} role="group" aria-label="Down">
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
          </div>}
        </div>
        {groups.length === 0 ? (
          <div className={styles.empty}>
            <h2>{emptyTitle(active, when !== undefined, playersPerSide)}</h2>
            <p>{emptyText(active, when !== undefined, playersPerSide)}</p>
            <Link className={`${ui.button} ${ui.primary}`} to={newPlay}>
              Draw a play
            </Link>
          </div>
        ) : (
          <div className={styles.groups}>
            {groups.map((group) => (
              <Group key={group.title} title={group.title} plays={group.plays} pageOf={pageOf} />
            ))}
          </div>
        )}
      </main>
    </>
  )
}

function emptyTitle(tab: Tab, filtered: boolean, teamSize: number): string {
  if (filtered) return 'No plays for this down'
  if (tab === 'mine') return "You haven't drawn a play yet"
  if (tab === 'special-teams') return 'No special teams plays yet'
  return `No plays for ${teamSize} players yet`
}

function emptyText(tab: Tab, filtered: boolean, teamSize: number): string {
  if (filtered) return 'Pick another down, or draw one. Plays you draw show under Every down.'
  if (tab === 'mine') return 'Draw one on a blank field, then watch it run.'
  if (tab === 'special-teams') return 'Draw your own kickoffs, punts, returns and field goals.'
  return `Draw your first play for ${teamSize} players, or change your team size in Settings.`
}

type GroupProps = { title: string; plays: Play[]; pageOf: Map<string, number> }

function Group({ title, plays, pageOf }: GroupProps) {
  return (
    <section className={styles.group} aria-label={title}>
      <h2 className={styles.groupTitle}>
        {title} <span className={styles.count}>{plays.length}</span>
      </h2>
      <div className={styles.grid}>
        {plays.map((play) => (
          <PlayCard key={play.id} play={play} page={pageOf.get(play.id) ?? 0} />
        ))}
      </div>
    </section>
  )
}
