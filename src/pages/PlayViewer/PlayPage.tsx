import { ArrowLeft, ChevronLeft, ChevronRight, ClipboardPen, Copy, Pencil, Send, Trash2 } from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayInfo } from '../../components/PlayInfo/PlayInfo'
import { PlaySheet } from '../../components/PlaySheet/PlaySheet'
import { Strengths } from '../../components/PlaySheet/Strengths'
import { SendPlay } from '../../components/SendPlay/SendPlay'
import { StarButton } from '../../components/StarButton/StarButton'
import { SectionTabs } from '../../components/SectionTabs/SectionTabs'
import ui from '../../components/ui/ui.module.css'
import { bookOf, playsFor } from '../../data/book'
import { familyOf } from '../../data/families'
import { draftToPlay } from '../../engine/draft'
import { describeOutcome, matchUp, runSpecial, type Outcome } from '../../engine/matchup'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import type { Play, Player } from '../../types/play'
import { NotFound } from '../NotFound'
import styles from './PlayPage.module.css'
import { OpponentPicker } from './OpponentPicker'
import { PlayViewer } from './PlayViewer'

// One page of the playbook: the play on the field, and its sheet.
export function PlayPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  // Which way the page was turned, or that an opponent was just picked.
  const { turned, picked, from }: { turned?: unknown; picked?: unknown; from?: unknown } = useLocation().state ?? {}
  // The list this was opened from. Kept from the start, since turning the page replaces the state.
  const [list] = useState(typeof from === 'string' ? from : undefined)
  const { drafts, remove } = useCustomPlays()
  const { playersPerSide: teamSize, format } = useLeague((state) => state.league)
  const ownPlays = useMemo(() => drafts.map(draftToPlay), [drafts])
  const { sections, pages } = useMemo(() => bookOf(ownPlays, teamSize, format), [ownPlays, teamSize, format])
  const index = pages.findIndex(({ play }) => play.id === id)

  // The opponent is in the address, so a matchup can be linked to.
  const current = pages[index]?.play
  const opponents = useMemo(() => {
    if (!current || current.category === 'special-teams') return []
    const other = current.category === 'offense' ? 'defense' : 'offense'
    // A coach's own play can have both sides drawn, with matchups of its own.
    const isBoth = (['offense', 'defense'] as const).every((side) => current.players.some((player) => player.side === side))
    const drawn = isBoth && ownPlays.includes(current) ? [{ ...current, category: other, name: 'Your matchups' } as const] : []
    return [...drawn, ...playsFor(teamSize, ownPlays, format).filter(({ category }) => category === other)]
  }, [current, ownPlays, teamSize, format])
  const opponent = opponents.find((option) => option.id === params.get('vs'))
  const matchup = useMemo(
    // Special teams plays come with the other team already on the field.
    () => (current?.category === 'special-teams' ? runSpecial(current) : current && opponent ? matchUp(current, opponent) : undefined),
    [current, opponent],
  )

  // Turning to another play on the same side keeps the opponent.
  function turn(by: 1 | -1) {
    const next = pages[index + by]?.play
    if (!next) return
    const keeps = opponent && opponent.id !== current?.id && next.category === current?.category
    navigate(`/plays/${next.id}${keeps ? `?vs=${opponent.id}` : ''}`, { state: { turned: by } })
  }

  function pickOpponent(vs: string) {
    setParams(vs ? { vs } : {}, { replace: true, state: { picked: true } })
  }

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    // The timeline and the list of opponents use the arrow keys too.
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.metaKey || event.altKey) return
    if (event.key === 'ArrowRight') turn(1)
    if (event.key === 'ArrowLeft') turn(-1)
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const [isSending, setIsSending] = useState(false)

  if (index === -1) return <NotFound />
  const page = pages[index]
  const { play, section, number } = page
  const family = familyOf(play)
  const draft = drafts.find((option) => option.id === id)
  const previous = pages[index - 1]?.play
  const next = pages[index + 1]?.play

  function handleDelete() {
    if (!draft || !window.confirm(`Delete "${draft.name}"? This can't be undone.`)) return
    if (remove(draft.id)) navigate('/plays?side=mine', { replace: true })
    else window.alert("Your browser wouldn't delete the play.")
  }

  return (
    <>
      <PageHeader
        start={
          <Link className={ui.iconButton} to={`/plays${list ?? `?side=${play.category}&in=${family.id}`}`} aria-label="Back to the playbook">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title={play.name}
        subtitle={`${family.title}, page ${number} of ${pages.length}`}
        info={
          <div className={styles.headerInfo}>
            <PlayInfo play={play} />
          </div>
        }
      >
        <button type="button" className={`${ui.iconButton} ${ui.primary} ${styles.send}`} aria-label="Send to players" onClick={() => setIsSending(true)}>
          <Send size={19} aria-hidden /> <span>Send</span>
        </button>
        <StarButton play={play} className={`${ui.iconButton} ${styles.tool} ${styles.extra}`} />
        {/* Game Day only knows downs, and special teams plays don't have one. */}
        {play.category !== 'special-teams' && (
          <Link className={`${ui.iconButton} ${styles.tool} ${draft ? styles.extra : ''}`} to={`/game-day?log=${play.id}`} aria-label="Log result">
            <ClipboardPen size={20} aria-hidden />
          </Link>
        )}
        {!draft && (
          <Link className={`${ui.iconButton} ${styles.tool}`} to={`/plays/new?from=${play.id}`} aria-label="Copy and edit">
            <Copy size={20} aria-hidden />
          </Link>
        )}
        {draft && (
          <>
            <Link className={`${ui.iconButton} ${styles.tool}`} to={`/plays/${draft.id}/edit`} aria-label="Edit play">
              <Pencil size={20} aria-hidden />
            </Link>
            <button
              type="button"
              className={`${ui.iconButton} ${styles.tool}`}
              aria-label="Delete play"
              onClick={handleDelete}
            >
              <Trash2 size={20} aria-hidden />
            </button>
          </>
        )}
        <div className={styles.turn}>
          <button
            type="button"
            className={ui.iconButton}
            aria-label="Previous page"
            disabled={!previous}
            onClick={() => turn(-1)}
          >
            <ChevronLeft aria-hidden />
          </button>
          <button
            type="button"
            className={ui.iconButton}
            aria-label="Next page"
            disabled={!next}
            onClick={() => turn(1)}
          >
            <ChevronRight aria-hidden />
          </button>
        </div>
      </PageHeader>
      {isSending && <SendPlay play={play} opponents={opponents} opponent={opponent} onClose={() => setIsSending(false)} />}
      <main className={styles.spread}>
        <div
          key={play.id}
          className={`${styles.page} ${turned === 1 ? styles.forward : ''} ${turned === -1 ? styles.back : ''}`}
        >
          <div className={styles.viewer}>
            <PlayViewer
              key={opponent?.id}
              play={play}
              matchup={matchup}
              result={matchup?.outcome && (opponent || play.category === 'special-teams') && <Result play={play} opponent={opponent ?? play} outcome={matchup.outcome} optioned={matchup.optioned} />}
              startsPlaying={picked === true && opponent !== undefined}
              picker={
                opponents.length > 0 && (
                  <OpponentPicker
                    play={play}
                    opponents={opponents}
                    value={opponent?.id ?? ''}
                    onChange={pickOpponent}
                    autoFocus={picked === true}
                  />
                )
              }
              showBothSides={draft !== undefined}
              onTurn={turn}
            />
          </div>
          <div className={styles.sheet}>
            {/* Defenders take different men against a different offense. */}
            <PlaySheet page={matchup && play.category === 'defense' ? { ...page, play: matchup.play } : page}>
              {opponents.length > 0 && <Strengths key={play.id} play={play} opponents={opponents} />}
            </PlaySheet>
          </div>
        </div>
        <div className={styles.tabs}>
          <SectionTabs sections={sections} active={section.id} />
        </div>
        {/* Phones have no room for these in the header. */}
        <nav className={styles.footer} aria-label="Turn the page">
          {previous && (
            <button type="button" onClick={() => turn(-1)}>
              <ChevronLeft size={20} aria-hidden /> <span>{previous.name}</span>
            </button>
          )}
          {next && (
            <button type="button" className={styles.next} onClick={() => turn(1)}>
              <span>{next.name}</span> <ChevronRight size={20} aria-hidden />
            </button>
          )}
        </nav>
      </main>
    </>
  )
}

type ResultProps = { play: Play; opponent: Play; outcome: Outcome; optioned?: Player[] }

// How it went, from the side whose page this is.
function Result({ play, opponent, outcome, optioned = [] }: ResultProps) {
  const [offense, defense] = play.category === 'offense' ? [play, opponent] : [opponent, play]
  const verdict =
    play.beats === opponent.id ? 'Good call.' : opponent.beats === play.id ? 'Bad call.' : undefined
  return (
    <>
      {verdict && <strong>{verdict} </strong>}
      {describeOutcome(outcome, offense.name, defense.name)}
      {optioned.length > 0 && ` ${optioned.map(({ label }) => label).join(' and ')} took the option.`}
    </>
  )
}
