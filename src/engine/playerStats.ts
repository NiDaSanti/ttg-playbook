import type { Game } from '../types/game'
import type { Group } from '../types/play'
import type { Credit, How, Result } from '../types/result'

// What each player did in games, added up from the plays that were logged. Nothing here is
// saved, so it can't disagree with the plays.

// How one kind of football counts things.
export type Scorebook = {
  hasRuns: boolean
  hasSacks: boolean
  // In flag, the play is dead when the ball is dropped.
  hasFumbles: boolean
  // High school and college take a sack off the quarterback's running. The pros don't.
  sacksAreRuns: boolean
  // What a stop is called.
  stop: { one: string; many: string }
}

export function scorebookOf(sheet: string): Scorebook {
  if (sheet === 'passing') return { hasRuns: false, hasSacks: false, hasFumbles: false, sacksAreRuns: false, stop: { one: 'touch', many: 'Touches' } }
  if (sheet.startsWith('flag')) return { hasRuns: true, hasSacks: true, hasFumbles: false, sacksAreRuns: false, stop: { one: 'flag pull', many: 'Flag pulls' } }
  return { hasRuns: true, hasSacks: true, hasFumbles: true, sacksAreRuns: sheet !== 'pro' && sheet !== 'arena', stop: { one: 'tackle', many: 'Tackles' } }
}

export type StatLine = {
  // Games with something logged for them.
  games: number
  throws: number
  completions: number
  passYards: number
  passTouchdowns: number
  picked: number
  sacked: number
  runs: number
  runYards: number
  longRun: number
  runTouchdowns: number
  targets: number
  catches: number
  catchYards: number
  longCatch: number
  catchTouchdowns: number
  fumbles: number
  stops: number
  // Two players can share one.
  sacks: number
  interceptions: number
  brokenUp: number
  recovered: number
}

// An interception ends in a turnover too. Any other turnover is a fumble.
const isFumble = ({ ending, how }: Result) => ending === 'turnover' && how !== 'interception'

export function lineOf(results: Result[], playerId: string, { sacksAreRuns }: Scorebook): StatLine {
  const line: StatLine = {
    games: 0, throws: 0, completions: 0, passYards: 0, passTouchdowns: 0, picked: 0, sacked: 0, runs: 0, runYards: 0, longRun: 0, runTouchdowns: 0,
    targets: 0, catches: 0, catchYards: 0, longCatch: 0, catchTouchdowns: 0, fumbles: 0, stops: 0, sacks: 0, interceptions: 0, brokenUp: 0, recovered: 0,
  }
  const games = new Set<string | undefined>()
  for (const result of results) {
    const { how, yards, ending, credits = [], gameId } = result
    const mine = credits.filter((credit) => credit.playerId === playerId)
    if (mine.length > 0) games.add(gameId)
    const isScore = ending === 'touchdown' ? 1 : 0
    const fumble = isFumble(result) ? 1 : 0
    for (const { did } of mine) {
      if (did === 'threw') {
        // A sack isn't a throw.
        if (how === 'sack') {
          line.sacked++
          line.fumbles += fumble
          if (sacksAreRuns) {
            line.runs++
            line.runYards += yards
          }
          continue
        }
        line.throws++
        if (how === 'interception') line.picked++
        if (how !== 'pass') continue
        line.completions++
        line.passYards += yards
        line.passTouchdowns += isScore
      } else if (did === 'target') {
        line.targets++
        if (how !== 'pass') continue
        line.longCatch = line.catches === 0 ? yards : Math.max(line.longCatch, yards)
        line.catches++
        line.catchYards += yards
        line.catchTouchdowns += isScore
        line.fumbles += fumble
      } else if (did === 'ran') {
        line.runs++
        line.runYards += yards
        line.longRun = Math.max(line.longRun, yards)
        line.runTouchdowns += isScore
        line.fumbles += fumble
      } else if (how === 'incomplete') line.brokenUp++
      else if (how === 'interception') line.interceptions++
      else if (fumble) line.recovered++
      else {
        line.stops++
        if (how === 'sack') line.sacks += 1 / credits.filter((credit) => credit.did === 'stopped').length
      }
    }
  }
  return { ...line, games: games.size }
}

// Who gets credit for a play, from who was picked. Nobody made the stop on a touchdown, and
// nobody was thrown to on a sack.
export function creditsFor(side: Result['side'], how: How | undefined, ending: Result['ending'], picked: { thrower?: string; ball?: string; stops: string[] }): Credit[] {
  if (side === 'defense') return ending === 'touchdown' ? [] : picked.stops.map((playerId) => ({ playerId, did: 'stopped' }))
  if (how === 'run') return picked.ball ? [{ playerId: picked.ball, did: 'ran' }] : []
  return [
    ...(picked.thrower ? [{ playerId: picked.thrower, did: 'threw' as const }] : []),
    ...(picked.ball && how !== 'sack' ? [{ playerId: picked.ball, did: 'target' as const }] : []),
  ]
}

// Where the ball ends up. A dropped pass comes back to where it was, and a sack never gains. An
// interception keeps its spot, because the other team starts there.
export const yardsOn = (how: How | undefined, yards: number): number => (how === 'incomplete' ? 0 : how === 'sack' ? Math.min(0, yards) : yards)

// Who usually does this, so they're offered first. On small teams everyone plays both ways, so
// the rest can still be picked.
export const USUALLY: Record<'threw' | 'ran' | 'target' | 'stopped', Group[]> = {
  threw: ['QB'],
  ran: ['QB', 'RB', 'WR', 'TE'],
  target: ['RB', 'WR', 'TE'],
  stopped: ['DL', 'LB', 'DB'],
}

// The game being played now: the latest one, unless nothing has happened in it for hours.
export function currentGame(games: Game[], logged: { gameId?: string; at: string }[], sheet: string, isRecent: (at: string) => boolean): Game | undefined {
  const last = games.filter((game) => game.sheet === sheet).sort((a, b) => a.at.localeCompare(b.at)).at(-1)
  if (!last) return undefined
  return isRecent(last.at) || logged.some(({ gameId, at }) => gameId === last.id && isRecent(at)) ? last : undefined
}

export function gameName({ opponent, at }: Game): string {
  const day = new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return opponent ? `${opponent}, ${day}` : `Game on ${day}`
}
