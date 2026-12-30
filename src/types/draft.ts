import { z } from 'zod'
import { MOST_MOVES, areaSchema, categorySchema, decideSchema, drawnPointSchema, fieldNoteSchema, groupSchema, howSchema, kickSchema, optionWhenSchema, positionSchema, sideSchema, situationSchema, takesSchema } from './play'

// A play as the editor sees it: drawn points and a speed instead of times.
export const speedSchema = z.enum(['slow', 'normal', 'fast'])

// What a defender does: go after the ball, follow a receiver, or cover an area.
export const defenderJobSchema = z.enum(['rush', 'man', 'zone'])

export const draftPlayerSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  side: sideSchema,
  group: groupSchema,
  start: positionSchema,
  // Where he runs after the snap, in order. Does not repeat the start.
  points: z.array(drawnPointSchema),
  pathType: z.enum(['route', 'block']),
  speed: speedSchema,
  // Defaults here and below keep plays saved before these existed.
  hot: z.boolean().default(false),
  job: defenderJobSchema.optional(),
  // The middle of his zone. Kept when the job changes, in case it changes back.
  zone: positionSchema.optional(),
  // The outline a coach drew around it, and the coach's own name for it.
  area: areaSchema.optional(),
  zoneName: z.string().max(16).optional(),
  // Pushes the runner from behind.
  pushes: z.boolean().optional(),
  // Who a man defender covers, or who a blocker blocks. Only counts while that's the job.
  takes: takesSchema.optional(),
  // Where he lines up before going in motion. `start` is where he is at the snap.
  motion: positionSchema.extend({ fast: z.boolean() }).optional(),
  // His second assignment. It starts from the same spot.
  option: z
    .object({
      when: optionWhenSchema,
      // The coach's own read, for 'other'.
      read: z.string(),
      points: z.array(drawnPointSchema),
      pathType: z.enum(['route', 'block']),
    })
    .optional(),
  // When the quarterback looks at him: 1 is first.
  read: z.number().int().min(1).max(5).optional(),
  // The pass is meant for him, whatever the defense does. Only one player at a time.
  target: z.boolean().optional(),
  // Runs with the ball.
  carries: z.boolean().optional(),
  // When he gets the ball behind the line: 1 is first. More than once if it comes back to him.
  gets: z.array(z.object({ order: z.number().int().min(1).max(MOST_MOVES), how: howSchema })).optional(),
  // Only for the quarterback: who he watches, and what he does instead of handing it off.
  decide: decideSchema.optional(),
  // Seconds to stand still after the snap before running.
  wait: z.number().min(0).max(2).optional(),
  // The assignment in the coach's words. Left out, it's read from the drawing.
  note: z.string().optional(),
})

export const draftSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  description: z.string().default(''),
  category: categorySchema,
  // What the team size and field were when it was drawn, in players and yards.
  teamSize: z.number().int().min(4).max(11).default(11),
  fieldWidth: z.number().min(20).max(53.3).default(53.3),
  // Which kind of football. See FORMATS.
  format: z.string().optional(),
  players: z.array(draftPlayerSchema),
  notes: z.array(fieldNoteSchema).optional(),
  // Only for special teams.
  kick: kickSchema.optional(),
  // The downs to call it on.
  goodOn: z.array(situationSchema).optional(),
  // When it was last saved, so the newer one wins if it's ever on two devices.
  savedAt: z.string().optional(),
})

export type Speed = z.infer<typeof speedSchema>
export type DefenderJob = z.infer<typeof defenderJobSchema>
export type DraftOption = NonNullable<z.infer<typeof draftPlayerSchema>['option']>
export type DraftPlayer = z.infer<typeof draftPlayerSchema>
export type Draft = z.infer<typeof draftSchema>
