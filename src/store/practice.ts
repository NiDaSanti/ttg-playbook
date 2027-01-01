import { z } from 'zod'
import { create } from 'zustand'
import { savedOne } from '../storage/savedOne'
import { groupSchema, sideSchema } from '../types/play'

const practiceSchema = z.object({
  // Left out when it was saved before there was a choice.
  side: sideSchema.default('offense'),
  // Whose job to practice, or everyone's on that side.
  who: z.union([groupSchema, z.literal('all')]),
  // Which plays: every one, the starred ones, or the coach's own.
  from: z.enum(['all', 'starred', 'mine']),
  // Who's practicing, by id. Left out when nobody is picked.
  playerId: z.string().optional(),
})

export type Practice = z.infer<typeof practiceSchema>
const saved = savedOne('practice', practiceSchema)

type PracticeStore = Practice & { change: (changes: Partial<Practice>) => void }

// What was picked on the Practice page, so it's the same next time. If the browser won't
// keep it, it still lasts until the page closes.
export const usePractice = create<PracticeStore>()((set, get) => ({
  ...(saved.read() ?? { side: 'offense', who: 'WR', from: 'all' }),
  change: (changes) => {
    const { side, who, from, playerId } = { ...get(), ...changes }
    saved.write({ side, who, from, playerId })
    set({ side, who, from, playerId })
  },
}))
