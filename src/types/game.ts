import { z } from 'zod'
import { sideSchema } from './play'
import { downSchema } from './result'

export const LONGEST_OPPONENT = 30

// One game, so what happened in it can be added up.
export const gameSchema = z.object({
  id: z.string().min(1),
  // The kind of football, the same id as its call sheet. Stats from different kinds don't mix.
  sheet: z.string().min(1),
  // Who it was against, if anyone typed it.
  opponent: z.string().max(LONGEST_OPPONENT).optional(),
  // When it started, as an ISO date.
  at: z.string(),
  changedAt: z.string().optional(),
})

export type Game = z.infer<typeof gameSchema>

// What happens in a game besides plays. 'score' fixes the score by hand, and 'period' starts the
// next quarter or half.
export const eventKindSchema = z.enum(['punt', 'field-goal', 'extra-point', 'penalty', 'timeout', 'period', 'score'])
export const teamSchema = z.enum(['us', 'them'])

// Dated like a play, and it keeps the down from before it, so it can be taken back.
export const gameEventSchema = downSchema.required({ spot: true }).extend({
  id: z.string().min(1),
  gameId: z.string().min(1),
  kind: eventKindSchema,
  // Our side of the ball when it happened.
  side: sideSchema,
  // Who did it. For a penalty, who it was on.
  team: teamSchema,
  // What `team` got for it. Negative only when the score was fixed.
  points: z.number().int().min(-99).max(99).default(0),
  // How long a kick was, or how far a penalty moved the ball.
  yards: z.number().int().min(0).max(99).optional(),
  // A punt that was run back for a touchdown.
  returned: z.boolean().optional(),
  // The quarter or half it starts.
  period: z.number().int().min(2).max(20).optional(),
  at: z.string(),
  changedAt: z.string().optional(),
})

export type GameEvent = z.infer<typeof gameEventSchema>
export type EventKind = z.infer<typeof eventKindSchema>
export type Team = z.infer<typeof teamSchema>
