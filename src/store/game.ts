import { z } from 'zod'
import { savedOne } from '../storage/savedOne'
import { sideSchema } from '../types/play'
import { downSchema } from '../types/result'

const gameSchema = z.object({
  // The kind of football. Another kind has another field.
  sheet: z.string(),
  side: sideSchema,
  now: downSchema.required({ spot: true }),
  look: z.string().optional(),
  // The play that was called and hasn't been logged.
  log: z.string().optional(),
  at: z.string(),
})
type Game = z.infer<typeof gameSchema>

const saved = savedOne('game', gameSchema)
// Longer than a game. After that it's a different one.
export const GAME_HOURS = 6
export const isThisGame = (at: string) => Date.now() - Date.parse(at) < GAME_HOURS * 3600_000

export function findGame(sheet: string): Game | undefined {
  const game = saved.read()
  return game?.sheet === sheet && isThisGame(game.at) ? game : undefined
}

// If the browser won't keep it, the address still has it until the page closes.
export const keepGame = (game: Omit<Game, 'at'>) => void saved.write({ ...game, at: new Date().toISOString() })
