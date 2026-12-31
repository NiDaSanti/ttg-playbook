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

export const endingSchema = z.enum(['normal', 'touchdown', 'turnover'])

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
  // When it was logged, as an ISO date.
  at: z.string(),
})

export type Down = z.infer<typeof downSchema>
export type Ending = z.infer<typeof endingSchema>
export type Result = z.infer<typeof resultSchema>
