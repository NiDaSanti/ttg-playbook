import { z } from 'zod'

// The rules a team plays by.
export const leagueSchema = z.object({
  playersPerSide: z.number().int().min(4).max(11),
  // Yards needed for a first down.
  firstDown: z.number().int().min(5).max(50),
  // Sideline to sideline, in yards.
  fieldWidth: z.number().min(20).max(53.3),
  // Which kind of football, for the ones that share a team size. See FORMATS.
  format: z.string().optional(),
  // Rules the play checker leaves alone, because this league does them its own way. See allowKey.
  allows: z.array(z.string()).optional(),
})

export type League = z.infer<typeof leagueSchema>
