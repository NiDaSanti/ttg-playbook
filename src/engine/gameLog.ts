import type { GameEvent, Team } from '../types/game'
import type { Side } from '../types/play'
import type { Result } from '../types/result'
import { isSecondHalf, type GameRules } from './gameRules'
import { worked } from './results'

// A whole game, from what was logged. The score isn't saved anywhere, so taking something back
// always fixes it.

export type Entry = { type: 'play'; id: string; at: string; side: Side; play: Result } | { type: 'event'; id: string; at: string; side: Side; event: GameEvent }

const TOUCHDOWN = 6
const SAFETY = 2

// Who has the ball, going by our side of it.
export const teamWith = (side: Side): Team => (side === 'offense' ? 'us' : 'them')
export const otherTeam = (team: Team): Team => (team === 'us' ? 'them' : 'us')

// Oldest first.
export function logOf(gameId: string | undefined, results: Result[], events: GameEvent[]): Entry[] {
  if (!gameId) return []
  return [
    ...results.filter((play) => play.gameId === gameId).map((play): Entry => ({ type: 'play', id: play.id, at: play.at, side: play.side, play })),
    ...events.filter((event) => event.gameId === gameId).map((event): Entry => ({ type: 'event', id: event.id, at: event.at, side: event.side, event })),
  ].sort((a, b) => a.at.localeCompare(b.at))
}

// What one thing was worth, and to whom.
export function pointsOf(entry: Entry): { team: Team; points: number } | undefined {
  const withBall = teamWith(entry.side)
  if (entry.type === 'play') {
    const { ending, returned } = entry.play
    if (ending === 'touchdown') return { team: withBall, points: TOUCHDOWN }
    if (ending === 'safety') return { team: otherTeam(withBall), points: SAFETY }
    return returned ? { team: otherTeam(withBall), points: TOUCHDOWN } : undefined
  }
  const { team, points, returned } = entry.event
  if (returned) return { team: otherTeam(team), points: TOUCHDOWN }
  return points === 0 ? undefined : { team, points }
}

export function scoreOf(log: Entry[]): Record<Team, number> {
  const score = { us: 0, them: 0 }
  for (const entry of log) {
    const got = pointsOf(entry)
    if (got) score[got.team] += got.points
  }
  return score
}

export const periodOf = (log: Entry[]): number => Math.max(1, ...log.flatMap((entry) => (entry.type === 'event' && entry.event.period) || []))

// They start over at halftime.
export function timeoutsLeft(log: Entry[], rules: GameRules): Record<Team, number> {
  const half = log.findIndex((entry) => entry.type === 'event' && entry.event.period !== undefined && isSecondHalf(entry.event.period, rules))
  const left = { us: rules.timeouts, them: rules.timeouts }
  for (const entry of log.slice(half + 1)) if (entry.type === 'event' && entry.event.kind === 'timeout') left[entry.event.team]--
  return { us: Math.max(0, left.us), them: Math.max(0, left.them) }
}

// Whoever kicked off to start the game gets the ball after halftime.
export function secondHalfSide(log: Entry[]): Side {
  const first = log.find((entry) => entry.type === 'play' || entry.event.kind !== 'score')
  return first?.side === 'offense' ? 'defense' : 'offense'
}

// What can still be added to the last thing that happened: the extra point, or a run back.
export function askAfter(last?: Entry): 'extra-point' | 'returned' | undefined {
  if (!last) return undefined
  if (pointsOf(last)?.points === TOUCHDOWN && !(last.type === 'event' && last.event.kind === 'score')) return 'extra-point'
  if (last.type === 'play') return last.play.ending === 'turnover' ? 'returned' : undefined
  return last.event.kind === 'punt' && last.event.yards !== undefined ? 'returned' : undefined
}

export type Drive = { side: Side; entries: Entry[]; plays: number; yards: number }

const endsDrive = (entry: Entry) => (entry.type === 'play' ? entry.play.ending !== 'normal' : entry.event.kind === 'punt' || entry.event.kind === 'field-goal')
// The extra point belongs to the touchdown before it.
const isLoose = (entry: Entry) => entry.type === 'event' && !['punt', 'field-goal', 'penalty'].includes(entry.event.kind)

// Each time a team had the ball, oldest first.
export function drivesOf(log: Entry[], rules: GameRules): Drive[] {
  const drives: Drive[] = []
  let isOver = true
  for (const entry of log) {
    const current = drives.at(-1)
    if (current && isLoose(entry)) {
      current.entries.push(entry)
      // Halftime ends a drive, even when the same team gets the ball next.
      if (entry.type === 'event' && entry.event.period !== undefined && isSecondHalf(entry.event.period, rules)) isOver = true
      continue
    }
    if (!current || isOver || current.side !== entry.side) drives.push({ side: entry.side, entries: [], plays: 0, yards: 0 })
    const drive = drives.at(-1)!
    drive.entries.push(entry)
    if (entry.type === 'play') {
      drive.plays++
      drive.yards += entry.play.yards
    }
    isOver = endsDrive(entry)
  }
  return drives
}

export type Tried = { tries: number; worked: number; yards: number }
export type Recap = {
  all: Tried
  // Ours only. Nobody says what the other team did on each play.
  runs: Tried
  passes: Tried
  // On 3rd and 4th down: how often the offense got it.
  late: { tries: number; made: number }
  // The calls that were used more than once, best first.
  calls: (Tried & { id: string; name: string })[]
  // What the other team was in, when the coach said.
  looks: { id: string; times: number }[]
}

const tried = (plays: Result[]): Tried => ({ tries: plays.length, worked: plays.filter(worked).length, yards: plays.reduce((sum, { yards }) => sum + yards, 0) })

// How one side of the ball is going. `isRunPlay` says what a play was drawn as, for when nobody
// said how it went.
export function recapOf(log: Entry[], side: Side, isRunPlay: (playId: string) => boolean): Recap {
  const plays = log.flatMap((entry) => (entry.type === 'play' && entry.side === side ? entry.play : []))
  const ran = ({ how, playId }: Result) => (how ? how === 'run' : isRunPlay(playId))
  const late = plays.filter(({ down }) => down >= 3)
  const counts = new Map<string, number>()
  for (const { opponentId } of plays) if (opponentId) counts.set(opponentId, (counts.get(opponentId) ?? 0) + 1)
  return {
    all: tried(plays),
    runs: tried(side === 'offense' ? plays.filter(ran) : []),
    passes: tried(side === 'offense' ? plays.filter((play) => !ran(play)) : []),
    late: { tries: late.length, made: late.filter(({ yards, distance, ending }) => ending === 'touchdown' || (ending === 'normal' && yards >= distance)).length },
    calls: [...new Set(plays.map(({ playId }) => playId))]
      .map((id) => {
        const own = plays.filter(({ playId }) => playId === id)
        return { id, name: own[0].playName, ...tried(own) }
      })
      .filter(({ tries }) => tries > 1)
      .sort((a, b) => b.worked / b.tries - a.worked / a.tries || b.tries - a.tries),
    looks: [...counts].map(([id, times]) => ({ id, times })).sort((a, b) => b.times - a.times),
  }
}
