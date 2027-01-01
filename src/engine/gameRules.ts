// How each kind of football scores and splits up a game. These are the usual rules. Leagues
// differ, so the score can always be fixed by hand.

export type GameRules = {
  // Quarters, or halves.
  periods: 2 | 4
  // For each team, each half.
  timeouts: number
  // In flag, a team gives the ball up and nobody kicks it.
  punt?: 'kick' | 'give'
  // Points for one. Left out when nobody kicks.
  fieldGoal?: number
  extras: { name: string; points: number }[]
  penalties: number[]
  // After a miss the other team starts where it was kicked, this far behind the line.
  missBack: number
}

const TACKLE: GameRules = {
  periods: 4, timeouts: 3, punt: 'kick', fieldGoal: 3, extras: [{ name: 'Kick', points: 1 }, { name: 'Run or pass', points: 2 }], penalties: [5, 10, 15], missBack: 0,
}
const FLAG: GameRules = { periods: 2, timeouts: 2, punt: 'give', extras: [{ name: 'From close', points: 1 }, { name: 'From far', points: 2 }], penalties: [5, 10], missBack: 0 }

export function gameRulesOf(sheet: string): GameRules {
  if (sheet.startsWith('flag')) return FLAG
  if (sheet === 'passing') return { ...FLAG, punt: undefined }
  // Kicking is harder with six players, so it's worth more.
  if (sheet === 'six') return { ...TACKLE, fieldGoal: 4, extras: [{ name: 'Run or pass', points: 1 }, { name: 'Kick', points: 2 }] }
  // Nobody punts indoors.
  if (sheet === 'arena') return { ...TACKLE, punt: undefined }
  return sheet === 'pro' ? { ...TACKLE, missBack: 7 } : TACKLE
}

const ORDINALS = ['1st', '2nd', '3rd', '4th']
export const periodName = (period: number, { periods }: GameRules): string =>
  period > periods ? `Overtime${period - periods > 1 ? ` ${period - periods}` : ''}` : `${ORDINALS[period - 1]} ${periods === 4 ? 'quarter' : 'half'}`

// Whether this one starts the second half.
export const isSecondHalf = (period: number, { periods }: GameRules): boolean => period === periods / 2 + 1
