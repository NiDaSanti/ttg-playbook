import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { playsFor } from '../../data/book'
import { draftToPlay } from '../../engine/draft'
import { GROUPS_ON, countAsks, sidesOf, type Who } from '../../engine/drill'
import { useCustomPlays } from '../../store/customPlays'
import { drillsFor } from '../../engine/report'
import { useLeague } from '../../store/league'
import { usePractice, type Practice } from '../../store/practice'
import { useStarred } from '../../store/starred'
import { drillKindSchema, type DrillKind } from '../../types/rep'
import { POSITIONS, REPS } from './drills'
import { usePracticing } from './usePracticing'

// Everything the Practice page and its drills need to know about what was picked: one play from
// the address, or the group of plays and the position from last time. A player who's been picked
// brings their own position.
export function usePracticePlays() {
  const drafts = useCustomPlays((state) => state.drafts)
  const starred = useStarred((state) => state.starred)
  const { playersPerSide: teamSize, format } = useLeague((state) => state.league)
  const { side: pickedSide, who: pickedWho, from, change } = usePractice()
  const { player } = usePracticing()
  const [params] = useSearchParams()
  const id = params.get('play')

  return useMemo(() => {
    const who = (!id && player?.group) || pickedWho
    const savedSide = !id && player ? (GROUPS_ON.defense.includes(player.group) ? 'defense' : 'offense') : pickedSide
    const plays = playsFor(teamSize, drafts.map(draftToPlay), format)
    const one = plays.find((play) => play.id === id)
    const has = (ids: string[]) => plays.filter((play) => play.category !== 'special-teams' && ids.includes(play.id)).map((play) => play.id)
    const own: Record<Exclude<Practice['from'], 'all'>, string[]> = { starred: has(starred), mine: has(drafts.map((draft) => draft.id)) }
    // A group that's been emptied since then doesn't leave the page with nothing on it.
    const picked = from === 'all' || own[from].length === 0 ? 'all' : from
    const only = one ? [one.id] : picked === 'all' ? undefined : own[picked]
    const chosen = only ? plays.filter((play) => only.includes(play.id)) : plays

    // One play is only for the side that runs it.
    const side = one ? (one.category === 'defense' ? 'defense' : 'offense') : savedSide
    const canAsk = (option: Practice['who']) => (option === 'all' || GROUPS_ON[side].includes(option)) && countAsks(chosen, option === 'all' ? side : option) > 0
    const positions = POSITIONS.filter((option) => canAsk(option.who))
    const at = positions.some((option) => option.who === who) ? who : 'all'
    const asked: Who = at === 'all' ? side : at

    const isReady = (kind: DrillKind) => {
      const { ours, theirs } = sidesOf(kind, plays, asked)
      return theirs.length > 0 && ours.some((play) => !only || only.includes(play.id))
    }
    const ready = new Set(drillKindSchema.options.filter(isReady))
    // For a player, only what their position does. Theirs may have no job in this kind of football.
    const isTheirs = at === who
    return {
      plays, one, only, own, from: picked, side, positions, who: at, asked, change, ready,
      mine: drillsFor(isTheirs ? asked : player && !one ? player.group : asked).filter((kind) => ready.has(kind) && (kind !== 'job' || isTheirs || !player)),
      // One play only has so much to ask.
      repsIn: (kind: DrillKind) => (kind === 'job' ? Math.min(REPS, countAsks(chosen, asked)) : REPS),
    }
  }, [drafts, starred, teamSize, format, pickedSide, pickedWho, player, from, change, id])
}
