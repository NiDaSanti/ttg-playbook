import { ArrowLeft, Plus, Search, X } from 'lucide-react'
import { useDeferredValue, useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayCard } from '../../components/PlayCard/PlayCard'
import { PlayFolder } from '../../components/PlayFolder/PlayFolder'
import { useSlideToCurrent } from '../../components/useSlideToCurrent'
import { SideTabs } from '../../components/SideTabs/SideTabs'
import ui from '../../components/ui/ui.module.css'
import { CATEGORIES, bookOf, isOwn } from '../../data/book'
import { FAMILIES, familyOf, findPlays, type Family } from '../../data/families'
import { draftToPlay } from '../../engine/draft'
import { situationNames } from '../../engine/facts'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import { useStarred } from '../../store/starred'
import { categorySchema, situationSchema, type Category, type Play } from '../../types/play'
import styles from './PlayList.module.css'

type Tab = Category | 'mine'

const TABS: { side: Tab; title: string }[] = [
  ...CATEGORIES.map(({ category, title }) => ({ side: category, title })),
  { side: 'mine', title: 'My Plays' },
]

type Folder = Pick<Family, 'id' | 'title' | 'about' | 'shelf'> & { plays: Play[] }

const STARRED = { id: 'starred', title: 'Starred', about: 'Plays you want close by', shelf: 'Yours' }

// The playbook: folders for one part of the game, the plays in one folder, or what a search found.
export function PlayList() {
  const drafts = useCustomPlays((state) => state.drafts)
  const starred = useStarred((state) => state.starred)
  const { playersPerSide, firstDown, format } = useLeague((state) => state.league)
  // Everything picked is in the address, so Back returns to it.
  const [params, setParams] = useSearchParams()
  const active: Tab =
    params.get('side') === 'mine'
      ? 'mine'
      : (categorySchema.safeParse(params.get('side')).data ?? 'offense')
  const address = params.get('find') ?? ''
  const [typed, setTyped] = useState(address)
  // What was typed goes in the address a moment later. If the address changes on its own, like when
  // Playbook is tapped in the menu, the box follows it.
  const [sent, setSent] = useState(address)
  const [seen, setSeen] = useState(address)
  if (address !== seen) {
    setSeen(address)
    if (address !== sent) {
      setSent(address)
      setTyped(address)
    }
  }
  // The letters show right away, and the plays as soon as they're ready.
  const find = useDeferredValue(typed)
  const isSearching = find.trim() !== ''
  // Kicks and plays a coach drew don't list their best downs, so there's nothing to filter there.
  // A search looks through the whole book.
  const hasDowns = (active === 'offense' || active === 'defense') && !isSearching
  const when = hasDowns ? situationSchema.safeParse(params.get('when')).data : undefined

  function change(changes: Record<string, string>) {
    setParams(
      (current) => {
        for (const [key, value] of Object.entries(changes)) {
          if (value) current.set(key, value)
          else current.delete(key)
        }
        return current
      },
      { replace: true },
    )
  }

  function search(text: string) {
    setTyped(text)
    if (text === '') send(text)
  }
  function send(text: string) {
    if (text === address) return
    setSent(text)
    change({ find: text })
  }
  const sendTyped = useEffectEvent(() => send(typed))
  useEffect(() => {
    const timer = setTimeout(() => sendTyped(), 300)
    return () => clearTimeout(timer)
  }, [typed])

  // The address of a folder, or of all of them. Keeps the down.
  function linkTo(folder?: string) {
    const next = new URLSearchParams({ side: active })
    if (folder) next.set('in', folder)
    if (when) next.set('when', when)
    return `/plays?${next}`
  }

  const { sections, pages } = useMemo(
    () => bookOf(drafts.map(draftToPlay), playersPerSide, format),
    [drafts, playersPerSide, format],
  )
  const pageOf = new Map(pages.map(({ play, number }) => [play.id, number]))
  const inTab = (tab: Tab) =>
    sections
      .filter((section) => (tab === 'mine' ? isOwn(section) : section.category === tab))
      .flatMap((section) => section.plays)

  const all = inTab(active)
  // A coach's own come first here, though they're at the back of the book.
  const folders: Folder[] = [
    { ...STARRED, plays: all.filter(({ id }) => starred.includes(id)) },
    ...FAMILIES.filter(({ shelf }) => shelf === 'Yours'),
    ...FAMILIES.filter(({ shelf }) => shelf !== 'Yours'),
  ]
    .map((folder) => ({
      ...folder,
      plays: 'plays' in folder ? folder.plays : all.filter((play) => familyOf(play).id === folder.id),
    }))
    .filter(({ plays }) => plays.length > 0)
  const fits = (play: Play) => !when || play.goodOn?.includes(when)
  const shown = folders
    .map((folder) => ({ ...folder, plays: folder.plays.filter(fits) }))
    .filter(({ plays }) => plays.length > 0)
  const open = isSearching ? undefined : folders.find(({ id }) => id === params.get('in'))

  const others = useSlideToCurrent(open?.id ?? '')

  // Plays drawn by a coach are few, so My Plays shows them without folders to open.
  const showsPlays = isSearching || active === 'mine' || open !== undefined
  const lists: { title: string; plays: Play[] }[] = isSearching
    ? CATEGORIES.map(({ category, title }) => ({
        title,
        plays: findPlays(pages.map(({ play }) => play).filter((play) => play.category === category), find),
      }))
    : open
      ? [{ title: open.title, plays: open.plays.filter(fits) }]
      : shown.filter(({ id }) => id !== STARRED.id)
  const filled = lists.filter(({ plays }) => plays.length > 0)
  const shelves = [...new Set(shown.map(({ shelf }) => shelf))]
  const isEmpty = showsPlays ? filled.length === 0 : shown.length === 0

  const tabs = (
    <SideTabs
      label="Part of the playbook"
      active={isSearching ? undefined : active}
      onChange={(side) => {
        setTyped('')
        change({ side, in: '', find: '' })
      }}
      tabs={TABS.map(({ side, title }) => ({
        side,
        title: (
          <>
            {title} <span className={styles.count}>{inTab(side).length}</span>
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
      onChange={(event) => change({ when: event.target.value })}
    >
      <option value="">Every down</option>
      {situations.map(([value, title]) => (
        <option key={value} value={value}>
          {title}
        </option>
      ))}
    </select>
  )
  const searchBox = (
    <div className={styles.search}>
      <Search size={18} aria-hidden />
      <input
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label="Find a play"
        placeholder="Find a play"
        value={typed}
        onChange={(event) => search(event.target.value)}
        // Opening a play leaves right away, and Back should return to this.
        onBlur={() => send(typed)}
      />
      {typed && (
        <button type="button" aria-label="Clear search" onClick={() => search('')}>
          <X size={18} aria-hidden />
        </button>
      )}
    </div>
  )

  const newPlay = `/plays/new?side=${active === 'mine' ? 'offense' : active}`
  const partName = TABS.find(({ side }) => side === active)?.title

  return (
    <>
      <PageHeader
        start={
          <Link className={ui.iconButton} to={open ? linkTo() : '/'} aria-label={open ? `All of ${partName}` : 'Dashboard'}>
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Playbook"
        info={
          <div className={styles.headerTools}>
            {tabs}
            {menu}
            {searchBox}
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
          <div className={styles.first}>
            {tabs}
            {searchBox}
          </div>
          {menu}
          {hasDowns && (
            <div className={styles.downs} role="group" aria-label="Down">
              {[['', 'Every down'], ...situations].map(([value, title]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={value === (when ?? '')}
                  onClick={() => change({ when: value })}
                >
                  {title}
                </button>
              ))}
            </div>
          )}
        </div>
        {/* From one folder straight to the next. */}
        {open && active !== 'mine' && (
          <nav ref={others} className={styles.others} aria-label="Folders">
            <Link to={linkTo()}>All folders</Link>
            {shown.map(({ id, title }) => (
              <Link key={id} to={linkTo(id)} replace aria-current={id === open.id ? 'page' : undefined}>
                {title}
              </Link>
            ))}
          </nav>
        )}
        {isEmpty ? (
          isSearching ? (
            <div className={styles.empty}>
              <h2>No plays found</h2>
              <p>Try one word, like a formation (Trips), a route (Slants) or a coverage (Cover 3).</p>
            </div>
          ) : (
            <div className={styles.empty}>
              <h2>{emptyTitle(active, when !== undefined, playersPerSide)}</h2>
              <p>{emptyText(active, when !== undefined, playersPerSide)}</p>
              <Link className={`${ui.button} ${ui.primary}`} to={newPlay}>
                Draw a play
              </Link>
            </div>
          )
        ) : (
          <div className={styles.groups}>
            {showsPlays
              ? filled.map(({ title, plays }) => (
                  <Group key={title} title={title} count={plays.length} about={open?.about}>
                    <div className={styles.grid}>
                      {plays.map((play) => (
                        <PlayCard key={play.id} play={play} page={pageOf.get(play.id) ?? 0} />
                      ))}
                    </div>
                  </Group>
                ))
              : shelves.map((shelf) => (
                  <Group key={shelf} title={shelf}>
                    <div className={`${styles.grid} ${styles.folders}`}>
                      {shown
                        .filter((folder) => folder.shelf === shelf)
                        .map(({ id, title, about, plays }) => (
                          <PlayFolder key={id} to={linkTo(id)} title={title} about={about} plays={plays} />
                        ))}
                    </div>
                  </Group>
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

type GroupProps = { title: string; count?: number; about?: string; children: ReactNode }

function Group({ title, count, about, children }: GroupProps) {
  return (
    <section aria-label={title}>
      <h2 className={styles.groupTitle}>
        {title} {count !== undefined && <span className={styles.count}>{count}</span>}
      </h2>
      {about && <p className={styles.about}>{about}</p>}
      {children}
    </section>
  )
}
