import { z } from 'zod'
import { groupSchema } from './play'

export const drillKindSchema = z.enum(['job', 'open', 'man-zone', 'blitz', 'run-pass', 'run-way', 'route'])

// One practice rep, and whether the call was right.
export const repSchema = z.object({
  id: z.string().min(1),
  kind: drillKindSchema,
  offenseId: z.string().min(1),
  defenseId: z.string().min(1),
  // Kept so the history still reads right if a play is deleted.
  offenseName: z.string(),
  defenseName: z.string(),
  // Whose job it was, in the drill about that.
  group: groupSchema.optional(),
  isRight: z.boolean(),
  // Who practiced. Left out when nobody was picked.
  playerId: z.string().min(1).optional(),
  // What was asked, what they said and what was right, so a report can say what they mix up.
  // Reps from before there were reports don't have these.
  question: z.string().optional(),
  said: z.string().optional(),
  answer: z.string().optional(),
  // How many answers there were to pick from.
  choices: z.number().int().positive().optional(),
  // Answered at half speed, so the time doesn't count.
  isSlow: z.boolean().optional(),
  // How long it took to answer, after the snap. Left out when time ran out.
  seconds: z.number().min(0).optional(),
  // When, as an ISO date.
  at: z.string(),
})

export type DrillKind = z.infer<typeof drillKindSchema>
export type RepResult = z.infer<typeof repSchema>
