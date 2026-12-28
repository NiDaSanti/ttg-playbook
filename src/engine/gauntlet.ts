import type { Play } from '../types/play'
import { describeOutcome, matchUp, type Matchup, type Outcome } from './matchup'

export type Test = { opponent: Play; matchup: Matchup; isWin: boolean; text: string }

// Yards a run needs to count as a good one.
const GOOD_RUN = 4

const offenseWins = (outcome: Outcome) => outcome.type === 'open' || (outcome.type === 'run' && outcome.yards >= GOOD_RUN)

// Runs a play against everything the other side might do. Leaves out any with nothing to judge.
export function runGauntlet(play: Play, opponents: Play[]): Test[] {
  const isOffense = play.category === 'offense'
  return opponents.flatMap((opponent) => {
    const matchup = matchUp(play, opponent)
    const { outcome } = matchup
    if (!outcome) return []
    const [offense, defense] = isOffense ? [play, opponent] : [opponent, play]
    return [{ opponent, matchup, isWin: offenseWins(outcome) === isOffense, text: describeOutcome(outcome, offense.name, defense.name) }]
  })
}

// How good that is, in words.
export function gradeOf(wins: number, tries: number): { stars: number; title: string } {
  const share = tries > 0 ? wins / tries : 0
  if (share === 1) return { stars: 5, title: 'Unstoppable' }
  if (share >= 0.75) return { stars: 4, title: 'Great play' }
  if (share >= 0.5) return { stars: 3, title: 'Solid' }
  if (share >= 0.25) return { stars: 2, title: 'Needs work' }
  return { stars: 1, title: 'Back to the drawing board' }
}
