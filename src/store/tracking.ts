import { z } from 'zod'
import { create } from 'zustand'
import { savedOne } from '../storage/savedOne'

const trackingSchema = z.object({
  passing: z.boolean().default(true),
  running: z.boolean().default(true),
  catching: z.boolean().default(true),
  defense: z.boolean().default(true),
})
export type Tracking = z.infer<typeof trackingSchema>
export type Part = keyof Tracking

const saved = savedOne('tracking', trackingSchema)

// Which player stats the coach wants. Game Day only asks about these.
export const useTracking = create<{ tracking: Tracking; change: (changes: Partial<Tracking>) => boolean }>()((set, get) => ({
  tracking: saved.read() ?? trackingSchema.parse({}),
  change: (changes) => {
    const tracking = { ...get().tracking, ...changes }
    if (!saved.write(tracking)) return false
    set({ tracking })
    return true
  },
}))
