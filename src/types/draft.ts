import { z } from 'zod'
import { groupSchema, positionSchema, sideSchema } from './play'

// A play as the editor sees it: drawn points and a speed instead of times.
export const speedSchema = z.enum(['slow', 'normal', 'fast'])

export const draftPlayerSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  side: sideSchema,
  group: groupSchema,
  start: positionSchema,
  // Where he runs after the snap, in order. Does not repeat the start.
  points: z.array(positionSchema),
  pathType: z.enum(['route', 'block']),
  speed: speedSchema,
  // Defaults here and below keep plays saved before these existed.
  hot: z.boolean().default(false),
})

export const draftSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  description: z.string().default(''),
  category: z.enum(['offense', 'defense']),
  players: z.array(draftPlayerSchema),
})

export type Speed = z.infer<typeof speedSchema>
export type DraftPlayer = z.infer<typeof draftPlayerSchema>
export type Draft = z.infer<typeof draftSchema>
