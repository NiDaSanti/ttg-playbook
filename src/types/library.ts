import { z } from 'zod'
import { defenderJobSchema } from './draft'
import { areaSchema, drawnPointSchema, groupSchema, positionSchema, sideSchema } from './play'

// Things a coach made once and wants to use again.

export const myFormationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  side: sideSchema,
  // Only fits the same number of players on the same field.
  teamSize: z.number().int(),
  fieldWidth: z.number(),
  players: z.array(
    z.object({
      label: z.string(),
      group: groupSchema,
      start: positionSchema,
      job: defenderJobSchema.optional(),
      zone: positionSchema.optional(),
      area: areaSchema.optional(),
      zoneName: z.string().max(16).optional(),
    }),
  ).min(1),
})

export const myRouteSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  // From a player on the left, so it can be turned around for the right.
  start: positionSchema,
  points: z.array(drawnPointSchema).min(1),
})

export type MyFormation = z.infer<typeof myFormationSchema>
export type MyRoute = z.infer<typeof myRouteSchema>
