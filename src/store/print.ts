import { z } from 'zod'
import { create } from 'zustand'
import { savedOne } from '../storage/savedOne'

const printSchema = z.object({
  // Offense and defense, one after the other, when both have a sheet.
  both: z.boolean(),
  color: z.boolean(),
  // Small drawings on the coach's sheet.
  pictures: z.boolean(),
  // What a wristband has on it: play names, drawings, or one player's own jobs.
  cards: z.enum(['names', 'pictures', 'jobs']),
  size: z.enum(['adult', 'youth']),
})
export type PrintOptions = z.infer<typeof printSchema>

const saved = savedOne('print', printSchema)

// How a coach likes to print, so it's the same next week. If the browser won't keep it, it still
// lasts until the page closes.
export const usePrint = create<{ options: PrintOptions; change: (changes: Partial<PrintOptions>) => void }>()((set, get) => ({
  options: saved.read() ?? { both: false, color: true, pictures: true, cards: 'names', size: 'adult' },
  change: (changes) => {
    const options = { ...get().options, ...changes }
    saved.write(options)
    set({ options })
  },
}))
