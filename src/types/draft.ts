import { z } from 'zod'
import { categorySchema, groupSchema, positionSchema, sideSchema } from './play'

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
  category: categorySchema,
  // What the team size and field were when it was drawn, in players and yards.
  teamSize: z.number().int().min(4).max(11).default(11),
  fieldWidth: z.number().min(20).max(53.3).default(53.3),
  players: z.array(draftPlayerSchema),
})

export type Speed = z.infer<typeof speedSchema>
export type DraftPlayer = z.infer<typeof draftPlayerSchema>
export type Draft = z.infer<typeof draftSchema>
