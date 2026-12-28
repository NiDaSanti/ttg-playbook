import { ChevronDown, MoveHorizontal, Play as PlayIcon, Shuffle, Sparkles, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import ui from '../../components/ui/ui.module.css'
import { looksFor } from '../../data/starters'
import { countSide } from '../../engine/draft'
import type { Test } from '../../engine/gauntlet'
import {
  bringIn, clearMatches, edgeOf, isOutOfPlace, leftOver, lineUpAcross, link, matchEveryone, pairsOf, shuffleCoverage, verdictOf,
  type Pair, type PairKind,
} from '../../engine/matchmaking'
import { describeOutcome, matchUp } from '../../engine/matchup'
import type { Draft, DraftPlayer } from '../../types/draft'
import type { Play } from '../../types/play'
import { Badge } from './Badge'
import styles from './Panel.module.css'

type MatchPanelProps = {
  draft: Draft
  play: Play
  // Picked on the field, and waiting for someone to be matched with.
  picked?: string
  onPick: (id: string) => void
  onChange: (players: DraftPlayer[]) => void
  onWatch: (test: Test) => void
  onLineUp: () => void
}

const TITLES: Record<PairKind, [title: string, about: string]> = {
  cover: ['Coverage', 'Defender on receiver'],
  block: ['Blocking', 'Blocker on rusher'],
}

// Who has who, one on one, and how it turns out.
export function MatchPanel({ draft, play, picked, onPick, onChange, onWatch, onLineUp }: MatchPanelProps) {
  const { players, teamSize, fieldWidth, format, category } = draft
  const ours = category === 'defense' ? 'defense' : 'offense'
  const theirs = ours === 'offense' ? 'defense' : 'offense'
  const hasBoth = countSide(players, ours) > 0 && countSide(players, theirs) > 0
  const [isChoosing, setIsChoosing] = useState(false)
  const looks = useMemo(() => looksFor(theirs, { teamSize, fieldWidth, format }), [theirs, teamSize, fieldWidth, format])
  // Both sides as drawn, run against each other.
  const live = useMemo((): (Test & { title: string; winner: string }) | undefined => {
    if (!hasBoth || category === 'special-teams') return undefined
    const opponent: Play = { ...play, category: theirs, name: theirs === 'defense' ? 'the defense' : 'the offense' }
    const matchup = matchUp(play, opponent)
    if (!matchup.outcome) return undefined
    const { winner, title } = verdictOf(matchup.outcome)
    return { opponent, matchup, isWin: winner === ours, text: describeOutcome(matchup.outcome, play.name, play.name), title, winner }
  }, [hasBoth, category, play, theirs, ours])

  if (countSide(players, ours) === 0) {
    return (
      <div className={styles.empty}>
        <p className={styles.about}>Line up your {ours} first. Then pick who has who.</p>
        <button type="button" className={`${ui.button} ${ui.primary}`} onClick={onLineUp}>
          Line up the {ours}
        </button>
      </div>
    )
  }

  const opponents = (
    <div className={styles.kinds} role="group" aria-label={`Bring in ${theirs === 'offense' ? 'an offense' : 'a defense'}`}>
      {looks.map((look) => (
        <button
          key={look.id}
          type="button"
          className={styles.tile}
          onClick={() => {
            onChange(bringIn(players, look, fieldWidth))
            setIsChoosing(false)
          }}
        >
          <strong>{look.name}</strong>
          {look.description?.split('. ')[0].replace(/\.$/, '')}
        </button>
      ))}
    </div>
  )

  if (!hasBoth) {
    return (
      <div>
        <h2 className={styles.heading}>Who are you facing?</h2>
        <p className={`${styles.about} ${styles.lead}`}>
          Bring in {theirs === 'offense' ? 'an offense' : 'a defense'}, then draw a line from one player to another to match them up.
        </p>
        {opponents}
      </div>
    )
  }

  const pairs = pairsOf(players)
  const left = leftOver(players, teamSize)
  const alone = [...left.receivers, ...left.rushers]
  const covering = pairs.filter(({ kind }) => kind === 'cover')

  function free(player: DraftPlayer, target: DraftPlayer) {
    const next = link(players, player.id, target.id, draft)
    if (next) onChange(next.players)
  }

  return (
    <>
      {live ? (
        <div className={`night ${styles.live}`} data-winner={live.winner} role="status">
          <span className={styles.meter} aria-hidden="true">
            <i>Offense</i>
            <i>Defense</i>
          </span>
          <span>
            <strong key={live.title}>{live.title}</strong>
            {live.text}
          </span>
          <button type="button" className={`${ui.button} ${ui.primary}`} onClick={() => onWatch(live)}>
            <PlayIcon size={18} aria-hidden /> Watch it live
          </button>
        </div>
      ) : (
        <p className={styles.warning}>Give someone on offense a route or the ball, and you’ll see who wins here.</p>
      )}

      <div className={styles.row}>
        <button type="button" className={ui.button} disabled={alone.length === 0 && covering.length > 0} onClick={() => onChange(matchEveryone(players, draft))}>
          <Sparkles size={17} aria-hidden /> Match everyone
        </button>
        <button type="button" className={ui.button} disabled={covering.length < 2} onClick={() => onChange(shuffleCoverage(players, draft))}>
          <Shuffle size={17} aria-hidden /> Shuffle
        </button>
        <button type="button" className={ui.button} disabled={pairs.length === 0} onClick={() => onChange(clearMatches(players))}>
          Clear
        </button>
      </div>

      {isOutOfPlace(players) && (
        <button type="button" className={ui.button} onClick={() => onChange(lineUpAcross(players, draft))}>
          <MoveHorizontal size={17} aria-hidden /> Line defenders up across
        </button>
      )}

      {alone.length > 0 && (
        <div>
          <h2 className={styles.heading}>
            Nobody has them <span>Tap one, then tap who takes them</span>
          </h2>
          <div className={styles.chips}>
            {alone.map((player) => (
              <button key={player.id} type="button" className={styles.chip} aria-label={`Match ${player.label}`} aria-pressed={picked === player.id} onClick={() => onPick(player.id)}>
                <Badge player={player} />
              </button>
            ))}
          </div>
        </div>
      )}

      {pairs.length === 0 && (
        <p className={styles.about}>
          Drag from one player to another on the field to match them up, or tap one and then the other. A defender covers a receiver, and a blocker takes a rusher.
        </p>
      )}

      {(['cover', 'block'] as const).map((kind) => {
        const some = pairs.filter((pair) => pair.kind === kind)
        return (
          some.length > 0 && (
            <div key={kind}>
              <h2 className={styles.heading}>
                {TITLES[kind][0]} <span>{TITLES[kind][1]}</span>
              </h2>
              <ul className={styles.cards}>
                {some.map((pair) => (
                  <Versus key={pair.target.id} pair={pair} picked={picked} onPick={onPick} onFree={free} />
                ))}
              </ul>
            </div>
          )
        )
      })}

      <div>
        <button type="button" className={styles.kind} aria-expanded={isChoosing} onClick={() => setIsChoosing(!isChoosing)}>
          <span>
            <strong>Change the {theirs}</strong>
            Matchups move to whoever fits best
          </span>
          <ChevronDown size={20} aria-hidden />
        </button>
        {isChoosing && opponents}
      </div>
    </>
  )
}

type VersusProps = {
  pair: Pair
  picked?: string
  onPick: (id: string) => void
  onFree: (player: DraftPlayer, target: DraftPlayer) => void
}

function Versus({ pair, picked, onPick, onFree }: VersusProps) {
  const { target, by, kind } = pair
  const edge = edgeOf(pair)
  const names = by.map(({ label }) => label).join(' and ')
  return (
    <li className={styles.versus} data-edge={edge.side}>
      {by.map((player) => (
        <button key={player.id} type="button" className={styles.chip} aria-label={`Change who ${player.label} has`} aria-pressed={picked === player.id} onClick={() => onPick(player.id)}>
          <Badge player={player} />
        </button>
      ))}
      <span className={styles.vs} aria-label={kind === 'cover' ? 'covers' : 'blocks'}>
        vs
      </span>
      <Badge player={target} />
      <span className={styles.edge}>{edge.text}</span>
      <button type="button" className={styles.free} aria-label={`Undo ${names} on ${target.label}`} onClick={() => onFree(by[by.length - 1], target)}>
        <X size={18} aria-hidden />
      </button>
    </li>
  )
}
