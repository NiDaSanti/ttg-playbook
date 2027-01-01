import { z } from 'zod'
import { sideSchema } from './play'

// Where the offense stands before the snap.
export const downSchema = z.object({
  down: z.number().int().min(1).max(4),
  // Yards to a first down, or to the goal line if that's closer.
  distance: z.number().int().min(1).max(99),
  redZone: z.boolean(),
  // Where the ball is, in yards from the goal line behind the offense. Left out when it was logged
  // before Game Day had a field.
  spot: z.number().int().min(1).max(99).optional(),
})

export const endingSchema = z.enum(['normal', 'touchdown', 'turnover', 'safety'])

// How the play went, when player stats are kept. With a turnover, 'run', 'pass', 'sack' or nothing
// means a fumble.
export const howSchema = z.enum(['run', 'pass', 'incomplete', 'sack', 'interception'])

// What one of our players did on a play. 'target' is who it was thrown to, caught or not.
export const creditSchema = z.object({ playerId: z.string().min(1), did: z.enum(['threw', 'target', 'ran', 'stopped']) })

// One play called in a game, and what happened.
export const resultSchema = downSchema.extend({
  id: z.string().min(1),
  playId: z.string().min(1),
  // Kept so the history still reads right if the play is deleted.
  playName: z.string(),
  // Players on each side. Results from before this was kept were all 11.
  teamSize: z.number().int().min(4).max(11).default(11),
  // Our side of the ball.
  side: sideSchema,
  // What the other team ran, if anyone caught it.
  opponentId: z.string().min(1).optional(),
  // What the offense gained. Negative for a loss.
  yards: z.number().int().min(-99).max(99),
  ending: endingSchema,
  // A turnover the other team ran back for a touchdown.
  returned: z.boolean().optional(),
  // Left out on results from before there were player stats, or when nobody was picked.
  gameId: z.string().min(1).optional(),
  how: howSchema.optional(),
  credits: z.array(creditSchema).max(4).optional(),
  // When it was logged, as an ISO date.
  at: z.string(),
  changedAt: z.string().optional(),
})

export type Down = z.infer<typeof downSchema>
export type How = z.infer<typeof howSchema>
export type Credit = z.infer<typeof creditSchema>
export type Ending = z.infer<typeof endingSchema>
export type Result = z.infer<typeof resultSchema>
