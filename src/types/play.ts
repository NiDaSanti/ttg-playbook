import { z } from 'zod'

// Positions are in yards, time is in seconds after the snap.
// x runs sideline to sideline. y is 0 at the line of scrimmage, positive downfield.
const x = z.number().min(0).max(53.3)
const y = z.number().min(-15).max(40)

export const positionSchema = z.object({ x, y })

export const pathPointSchema = z.object({ x, y, time: z.number().min(0) })

// A point as a coach draws it.
export const drawnPointSchema = positionSchema.extend({
  // The way here isn't straight. It curves through this spot halfway.
  bend: positionSchema.optional(),
  // The cut here is rounded, not sharp.
  round: z.boolean().optional(),
})

export const sideSchema = z.enum(['offense', 'defense'])

export const groupSchema = z.enum(['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB'])

// What the defense has to show for a player to take his second path. 'other' is a read
// in the coach's own words, so the app can't tell when it happens.
export const optionWhenSchema = z.enum(['man', 'zone', 'blitz', 'press', 'off', 'other'])

// How the ball gets to the next player. A fake looks like a handoff, and nobody gets it.
export const howSchema = z.enum(['hand', 'pitch', 'fake'])
// The most times the ball can change hands before it's run or thrown.
export const MOST_MOVES = 4
// The quarterback watches one defender. If he goes after the back, the quarterback keeps the
// ball or throws it. If he doesn't, the back gets it.
export const decideSchema = z.object({ key: z.enum(['end', 'backer']), then: z.enum(['keep', 'throw']) })

// One on one with someone on the other side: who to cover, or who to block. Described, so
// it still works against a team that lines up differently.
export const takesSchema = z.object({
  // Exactly who, when the other side is drawn on the same play.
  id: z.string().min(1).optional(),
  label: z.string().min(1),
  group: groupSchema,
  // Where they stand, as a share of the field from left to right.
  across: z.number().min(0).max(1),
  // "Left end".
  name: z.string().min(1),
})

// An outline drawn on the field. The last spot joins the first.
export const areaSchema = z.array(positionSchema).min(3).max(24)

export const playerSchema = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    side: sideSchema,
    group: groupSchema,
    // What to do on this play. Left out, it's worked out from the path.
    job: z.string().min(1).optional(),
    // For a defender who doesn't rush: 'man' follows a receiver, a spot is the middle
    // of a zone. Lets the defense react to any play.
    covers: z.union([z.literal('man'), positionSchema]).optional(),
    // The outline of his zone, when a coach drew one, and what it's called.
    area: areaSchema.optional(),
    zoneName: z.string().max(16).optional(),
    // Gets behind the runner and pushes.
    pushes: z.boolean().optional(),
    takes: takesSchema.optional(),
    start: positionSchema,
    // Field motion: how long it takes to reach the start position.
    motion: z.object({ x, y, seconds: z.number().positive() }).optional(),
    // How the path is drawn. Left out means a route.
    pathType: z.enum(['route', 'block']).optional(),
    // Empty means the player stands still.
    path: z.array(pathPointSchema),
    // The few points a curved path was drawn from. Left out when the path is straight pieces.
    drawn: z.array(drawnPointSchema).optional(),
    // A second assignment, for when the defense shows something. Replaces the path.
    option: z
      .object({
        when: optionWhenSchema,
        read: z.string().optional(),
        pathType: z.enum(['route', 'block']).optional(),
        path: z.array(pathPointSchema),
        drawn: z.array(drawnPointSchema).optional(),
      })
      .optional(),
  })
  .refine(
    ({ start, path, option }) =>
      [path, option?.path ?? []].every(
        ([first]) => !first || (first.time === 0 && first.x === start.x && first.y === start.y),
      ),
    { path: ['path'], message: 'Path must begin at the start position at time 0' },
  )
  .refine(
    ({ path, option }) =>
      [path, option?.path ?? []].every((points) =>
        points.every((point, i) => i === 0 || point.time > points[i - 1].time),
      ),
    { path: ['path'], message: 'Path times must increase' },
  )

// Who can be thrown to when a blitz comes. On small teams, linemen can catch too.
export function canBeHot(group: Group, teamSize = 11): boolean {
  return ['WR', 'TE', 'RB'].includes(group) || (group === 'OL' && teamSize <= 7)
}

// The three parts of a playbook.
export const categorySchema = z.enum(['offense', 'defense', 'special-teams'])

// How plays are grouped on the dashboard. The first three are offense, and the last is special teams.
export const kindSchema = z.enum(['run', 'play-action', 'pass', 'blitz', 'front', 'coverage', 'kick'])

// A kick: who kicks it, where it comes down, and who gets it there.
export const kickSchema = z.object({
  type: z.enum(['kickoff', 'onside', 'punt', 'field-goal']),
  // The team this play is for. The kicking team is the offense.
  side: sideSchema,
  by: z.string().min(1).optional(),
  // Nobody has to field it: a field goal just goes through.
  returner: z.string().min(1).optional(),
  to: positionSchema,
})

// The downs a play suits.
export const situationSchema = z.enum(['first', 'short', 'medium', 'long', 'red-zone'])

// Words a coach puts on the field.
export const fieldNoteSchema = positionSchema.extend({ id: z.string().min(1), text: z.string().max(60) })

export const playSchema = z
  .object({
    id: z.string().min(1),
    version: z.number().int().positive(),
    name: z.string().min(1),
    category: categorySchema,
    // Built-in plays have one. A coach's own plays are grouped separately.
    kind: kindSchema.optional(),
    players: z
      .array(playerSchema)
      .min(1)
      .refine((players) => new Set(players.map((p) => p.id)).size === players.length, {
        message: 'Player ids must be unique',
      }),
    // Players on each side, and yards across the field. Left out, it's the full game.
    teamSize: z.number().int().optional(),
    fieldWidth: z.number().optional(),
    // Id of the play on the other side that this one beats.
    beats: z.string().min(1).optional(),
    // For a defense: when it ends the play it beats, in seconds after the snap.
    stopsAt: z.number().positive().optional(),
    // What the play is, in a sentence or two.
    description: z.string().optional(),
    // Id of the player to throw to right away if a blitz comes.
    hotReceiver: z.string().min(1).optional(),
    // Id of the player the pass always goes to, open or not. Nobody else is looked at.
    passTo: z.string().min(1).optional(),
    // Ids of receivers in the order the quarterback looks at them.
    reads: z.array(z.string().min(1)).optional(),
    // Id of the player who runs the ball.
    ballCarrier: z.string().min(1).optional(),
    // Everyone the ball goes to behind the line, in order, starting from the quarterback. Left
    // out when he just hands it to the ball carrier.
    moves: z.array(z.object({ to: z.string().min(1), how: howSchema })).min(1).max(MOST_MOVES).optional(),
    decide: decideSchema.optional(),
    // Ids of the defenders who go after the ball instead of covering.
    rushers: z.array(z.string().min(1)).optional(),
    // When to call it.
    goodOn: z.array(situationSchema).optional(),
    notes: z.array(fieldNoteSchema).optional(),
    kick: kickSchema.optional(),
  })
  .refine(
    ({ hotReceiver, players, teamSize }) =>
      hotReceiver === undefined ||
      players.some((player) => player.id === hotReceiver && canBeHot(player.group, teamSize)),
    { path: ['hotReceiver'], message: 'Hot receiver must be someone in the play who can catch' },
  )
  .refine(
    ({ passTo, players, teamSize }) =>
      passTo === undefined || players.some((player) => player.id === passTo && player.side === 'offense' && canBeHot(player.group, teamSize)),
    { path: ['passTo'], message: 'The pass must go to someone in the play who can catch' },
  )
  .refine(
    ({ ballCarrier, players }) =>
      ballCarrier === undefined ||
      players.some((player) => player.id === ballCarrier && player.side === 'offense'),
    { path: ['ballCarrier'], message: 'Ball carrier must be on offense in the play' },
  )
  .refine(
    ({ moves = [], players }) => moves.every(({ to }) => players.some((player) => player.id === to && player.side === 'offense')),
    { path: ['moves'], message: 'The ball can only go to someone on offense in the play' },
  )
  .refine(
    ({ rushers = [], players }) =>
      rushers.every((id) => players.some((player) => player.id === id && player.side === 'defense')),
    { path: ['rushers'], message: 'Rushers must be defenders in the play' },
  )

export type Position = z.infer<typeof positionSchema>
export type DrawnPoint = z.infer<typeof drawnPointSchema>
export type PathPoint = z.infer<typeof pathPointSchema>
export type Side = z.infer<typeof sideSchema>
export type Group = z.infer<typeof groupSchema>
export type Takes = z.infer<typeof takesSchema>
export type Player = z.infer<typeof playerSchema>
export type How = z.infer<typeof howSchema>
export type Decide = z.infer<typeof decideSchema>
export type OptionWhen = z.infer<typeof optionWhenSchema>
export type Category = z.infer<typeof categorySchema>
export type PlayKind = z.infer<typeof kindSchema>
export type Situation = z.infer<typeof situationSchema>
export type FieldNote = z.infer<typeof fieldNoteSchema>
export type Kick = z.infer<typeof kickSchema>
export type Play = z.infer<typeof playSchema>
