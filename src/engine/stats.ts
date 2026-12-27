import type { Category, Play, Situation } from '../types/play'
import type { Result } from '../types/result'
import { worked } from './results'

export type Tally = { tries: number; wins: number; averageYards: number }

export function tally(results: Result[]): Tally {
  const yards = results.reduce((sum, result) => sum + result.yards, 0)
  return {
    tries: results.length,
    wins: results.filter(worked).length,
    averageYards: results.length > 0 ? yards / results.length : 0,
  }
}

// How our calls did on each down, 1st to 4th.
export function byDown(results: Result[]): (Tally & { down: number })[] {
  return [1, 2, 3, 4].map((down) => ({
    down,
    ...tally(results.filter((result) => result.down === down)),
  }))
}

// Fewer results than this is luck, not a best call.
export const MIN_BEST = 3

// The plays that work most often. One lucky call doesn't beat 9 out of 10, so each
// play is ranked as if it also had two results that worked and two that didn't.
export function bestCalls(plays: Play[], results: Result[]): (Tally & { play: Play })[] {
  const score = ({ wins, tries }: Tally) => (wins + 2) / (tries + 4)
  return plays
    .map((play) => ({ play, ...tally(results.filter(({ playId }) => playId === play.id)) }))
    .filter(({ tries, wins }) => tries >= MIN_BEST && wins > 0)
    .sort((a, b) => score(b) - score(a) || b.tries - a.tries)
}

// How many plays suit a situation. Zero is a hole in the playbook.
export function countFor(plays: Play[], category: Category, situation: Situation): number {
  return plays.filter((play) => play.category === category && play.goodOn?.includes(situation))
    .length
}
