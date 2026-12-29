import { z } from 'zod'

// A challenge someone won, and the play that did it.
export const badgeSchema = z.object({ id: z.string().min(1), playName: z.string(), at: z.string() })
export type Badge = z.infer<typeof badgeSchema>
