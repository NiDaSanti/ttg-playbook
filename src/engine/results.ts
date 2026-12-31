import type { Play, Situation } from '../types/play'
import type { Down, Result } from '../types/result'
import { situationNames } from './facts'

export const firstDownOf = (distance: number): Down => ({ down: 1, distance, redZone: false })
export const FIRST_AND_TEN = firstDownOf(10)

// The share of the distance the offense must gain for a play to have worked.
const NEEDED: Record<number, number> = { 1: 0.4, 2: 0.6, 3: 1, 4: 1 }

// Before there are results, a play starts from what the playbook says about it.
// PRIOR_WEIGHT is how many results that advice is worth, so real ones take over.
const PRIOR = 0.5
const PRIOR_GOOD_ON = 0.1
const PRIOR_MATCHUP = 0.2
const PRIOR_WEIGHT = 4
// A result from another down, or against another look, still counts, but less.
const OTHER_WEIGHT = 0.4
// Fewer results than this is too few to show a percentage.
export const MIN_RESULTS = 5

// Short, medium and long are shares of what a first down takes: 2, 6 and 10 yards
// when it takes 10.
export function situationOf({ down, distance, redZone }: Down, firstDown = 10): Situation {
  if (redZone) return 'red-zone'
  if (distance <= firstDown * 0.2) return 'short'
  if (distance > firstDown) return 'long'
  if (down === 1) return 'first'
  if (distance <= firstDown * 0.6) return 'medium'
  return down === 2 ? 'first' : 'long'
}

// Whether the call worked for our side.
export function worked({ side, down, distance, yards, ending }: Result): boolean {
  const offenseWon =
    ending === 'touchdown' || (ending === 'normal' && yards >= distance * NEEDED[down])
  return side === 'offense' ? offenseWon : !offenseWon
}

export type PlayRecord = { tries: number; wins: number; averageYards: number }

export function recordOf(playId: string, results: Result[]): PlayRecord {
  const own = results.filter((result) => result.playId === playId)
  const yards = own.reduce((sum, result) => sum + result.yards, 0)
  return {
    tries: own.length,
    wins: own.filter(worked).length,
    averageYards: own.length > 0 ? yards / own.length : 0,
  }
}

export type Suggestion = PlayRecord & {
  play: Play
  // From 0 to 1. Only worth showing when `tries` reaches MIN_RESULTS.
  chance: number
  reasons: string[]
}

// Ranks the plays for this down, best first. `look` is what the other team is
// expected to run.
export function suggest(
  plays: Play[],
  now: Down,
  look: Play | undefined,
  results: Result[],
  firstDown = 10,
): Suggestion[] {
  const situation = situationOf(now, firstDown)
  return plays
    .map((play) => {
      const goodOn = play.goodOn?.includes(situation) ?? false
      const beatsLook = look !== undefined && play.beats === look.id
      const losesToLook = look !== undefined && look.beats === play.id
      const prior =
        PRIOR +
        (goodOn ? PRIOR_GOOD_ON : 0) +
        (beatsLook ? PRIOR_MATCHUP : 0) -
        (losesToLook ? PRIOR_MATCHUP : 0)

      let total = PRIOR_WEIGHT
      let wins = prior * PRIOR_WEIGHT
      for (const result of results) {
        if (result.playId !== play.id) continue
        const weight =
          (situationOf(result, firstDown) === situation ? 1 : OTHER_WEIGHT) *
          (look === undefined || result.opponentId === look.id ? 1 : OTHER_WEIGHT)
        total += weight
        if (worked(result)) wins += weight
      }

      const reasons = [
        beatsLook && `Beats ${look.name}`,
        losesToLook && `Loses to ${look.name}`,
        goodOn && `Good on ${situationNames(firstDown)[situation].toLowerCase()}`,
      ].filter((reason) => reason !== false)
      return { play, chance: wins / total, reasons, ...recordOf(play.id, results) }
    })
    .sort((a, b) => b.chance - a.chance)
}

// How much each recent call of the same play counts against it, next to a chance from 0 to 1.
const JUST_CALLED = 0.04

// Moves down plays that were just called, so the same one isn't always on top. One that keeps
// working stays there.
export function freshFirst(suggestions: Suggestion[], recent: Result[]): Suggestion[] {
  const score = ({ play, chance }: Suggestion) => chance - JUST_CALLED * recent.filter(({ playId }) => playId === play.id).length
  return [...suggestions].sort((a, b) => score(b) - score(a))
}

// The down that follows. Starts over after a score, a turnover or a failed 4th.
export function nextDown(
  { down, distance, redZone }: Down,
  { yards, ending }: Pick<Result, 'yards' | 'ending'>,
  firstDown = 10,
): Down {
  if (ending !== 'normal') return firstDownOf(firstDown)
  if (yards >= distance) return { ...firstDownOf(firstDown), redZone }
  if (down === 4) return firstDownOf(firstDown)
  return { down: down + 1, distance: Math.min(99, distance - yards), redZone }
}

const ORDINALS = ['1st', '2nd', '3rd', '4th']

export function downName({ down, distance }: Pick<Down, 'down' | 'distance'>): string {
  return `${ORDINALS[down - 1]} & ${distance}`
}
