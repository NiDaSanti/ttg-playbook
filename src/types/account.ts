import { z } from 'zod'

export const PLAN_IDS = ['free', 'license', 'team'] as const
export type PlanId = (typeof PLAN_IDS)[number]

// Whoever is signed in. Coaches only for now: players open the links they're sent.
export const accountSchema = z.object({
  id: z.string().min(1),
  email: z.string().min(1),
  // Missing until the coach has set their team up.
  team: z.string().min(1).optional(),
  // Only the server may change this, once a payment goes through.
  plan: z.enum(PLAN_IDS),
})

export type Account = z.infer<typeof accountSchema>
