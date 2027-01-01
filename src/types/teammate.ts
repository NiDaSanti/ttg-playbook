import { z } from 'zod'
import { groupSchema } from './play'

export const LONGEST_NAME = 24

// Someone who practices on this device. Many are kids, so it's only what practice needs: a
// first name or a number is enough.
export const teammateSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(LONGEST_NAME),
  group: groupSchema,
  changedAt: z.string().optional(),
})

export type Teammate = z.infer<typeof teammateSchema>
