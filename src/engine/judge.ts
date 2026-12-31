import { looksFor } from '../data/starters'
import type { Draft, DraftPlayer } from '../types/draft'
import type { Play } from '../types/play'
import { coveragesFor, pressuresFor, runCoverage, runPressure } from './coverages'
import { draftToPlay } from './draft'
import { runGauntlet } from './gauntlet'
import type { Outcome } from './matchup'
import { treesFor } from './routes'
import { canBlitz, problemsIn, startLegal } from './rules'

// Scores a play while it's being drawn, and looks for changes that would score better. Both
// take a while, so they run in the background (see judge.worker.ts).

// How it goes against one look from the other team.
export type Score = {
  id: string
  name: string
  isWin: boolean
  result: Outcome['type']
  // How far downfield the catch or the run was.
  yards: number
  // What makes this look hard: a blitz, man or zone from a defense, a run or a pass from an offense.
  traits: ('blitz' | 'man' | 'zone' | 'run' | 'pass')[]
}

// One change to one player, or to the whole coverage.
export type Idea = { title: string; about: string; players: DraftPlayer[]; wins: number }
type Change = Omit<Idea, 'wins'> & { who: string }

const oursOf = ({ category, players }: Draft) => players.filter(({ side }) => side === (category === 'defense' ? 'defense' : 'offense'))

// Nothing to score until someone has something to do.
export const canJudge = (draft: Draft): boolean =>
  draft.category !== 'special-teams' && oursOf(draft).some(({ points, carries, job }) => points.length > 0 || carries || job)

function traitsOf({ category, kind, players }: Play): Score['traits'] {
  if (category !== 'defense') return [kind === 'run' ? 'run' : 'pass']
  return [players.some(({ covers }) => covers === 'man') ? 'man' : 'zone', ...(kind === 'blitz' ? ['blitz' as const] : [])]
}

const opponentsOf = (draft: Draft) => looksFor(draft.category === 'defense' ? 'offense' : 'defense', draft)

function score(draft: Draft, opponents: Play[]): Score[] {
  return runGauntlet(draftToPlay(draft), opponents).map(({ opponent, matchup: { outcome }, isWin }) => ({
    id: opponent.id,
    name: opponent.name,
    isWin,
    result: outcome!.type,
    yards: outcome!.type === 'open' || outcome!.type === 'run' ? outcome!.yards : 0,
    traits: traitsOf(opponent),
  }))
}

export const judge = (draft: Draft): Score[] => (canJudge(draft) ? score(draft, opponentsOf(draft)) : [])

const winsIn = (scores: Score[]) => scores.filter(({ isWin }) => isWin).length

// Every small change worth trying.
function changesTo(draft: Draft): Change[] {
  const { players, fieldWidth } = draft
  if (draft.category === 'defense') {
    return [
      ...coveragesFor(players, fieldWidth).map((call) => ({ who: 'coverage', title: `Play ${call.name}`, about: call.about, players: runCoverage(players, call, fieldWidth) })),
      ...(canBlitz(draft) ? pressuresFor(players, fieldWidth) : []).map((call) => ({ who: 'blitz', title: call.name, about: call.about, players: startLegal(draft, runPressure(players, call, fieldWidth)) })),
    ]
  }
  const isRun = players.some(({ carries }) => carries)
  return players
    .filter((player) => player.side === 'offense' && (isRun ? player.carries : player.group === 'WR' || player.group === 'TE' || player.group === 'RB') && !player.option)
    .flatMap((player) =>
      treesFor(player, fieldWidth)
        .filter(({ title }) => (title === 'Run') === isRun)
        .flatMap(({ presets }) => presets)
        .filter(({ points, pathType }) => pathType === 'route' && points.length > 0)
        .map(({ name, points, pathType }) => {
          const next = players.map((other) => (other.id === player.id ? { ...player, points, pathType } : other))
          return { who: player.id, title: `${player.label}: ${name}`, about: isRun ? 'A different path for the ball' : 'A different route', players: next }
        }),
    )
}

const KEEP = 3
const EACH = 2

// The first few from each player, so the ideas aren't all about the same one.
function perPlayer<T>(list: T[], most: number, who: (item: T) => string): T[] {
  const seen = new Map<string, number>()
  return list.filter((item) => {
    const count = (seen.get(who(item)) ?? 0) + 1
    seen.set(who(item), count)
    return count <= most
  })
}

// The best few changes. Each is tried on what beats the play now, and only the ones that
// help there are run against everything, since that takes much longer.
export function findIdeas(draft: Draft): Idea[] {
  if (!canJudge(draft)) return []
  const opponents = opponentsOf(draft)
  const now = score(draft, opponents)
  const wins = winsIn(now)
  const lost = opponents.filter(({ id }) => now.some((test) => test.id === id && !test.isWin))
  if (lost.length === 0) return []
  // An idea shouldn't break a rule the play doesn't break already.
  const problems = problemsIn(draft).length
  const helpful = changesTo(draft)
    .filter(({ players }) => problemsIn({ ...draft, players }).length <= problems)
    .map((change) => ({ change, gained: winsIn(score({ ...draft, players: change.players }, lost)) }))
    .filter(({ gained }) => gained > 0)
    .sort((a, b) => b.gained - a.gained)
  const tried = perPlayer(helpful, EACH, ({ change }) => change.who)
    .map(({ change }) => ({ ...change, wins: winsIn(score({ ...draft, players: change.players }, opponents)) }))
    .filter((idea) => idea.wins > wins)
    .sort((a, b) => b.wins - a.wins)
  return perPlayer(tried, draft.category === 'defense' ? EACH : 1, ({ who }) => who).slice(0, KEEP)
}
