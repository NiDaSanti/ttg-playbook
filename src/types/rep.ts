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
  // How long it took to answer, after the snap. Left out when time ran out.
  seconds: z.number().min(0).optional(),
  // When, as an ISO date.
  at: z.string(),
})

export type DrillKind = z.infer<typeof drillKindSchema>
export type RepResult = z.infer<typeof repSchema>
