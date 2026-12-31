import { z } from 'zod'

export const sheetSectionSchema = z.enum(['openers', 'first', 'short', 'medium', 'long', 'red-zone', 'must'])

const callsSchema = z.object({
  // The number each play is called by, by play id. It stays the same while the play is on the
  // sheet, so wristbands that are already printed stay right.
  numbers: z.record(z.string(), z.number().int().min(1)),
  // Play ids, in order. A play can be in more than one.
  sections: z.partialRecord(sheetSectionSchema, z.array(z.string())),
})

// What a coach plans to call in a game.
export const sheetSchema = z.object({
  // The kind of football. There's one sheet for each.
  id: z.string().min(1),
  // Who it's for, like "vs Eagles".
  name: z.string().optional(),
  offense: callsSchema,
  defense: callsSchema,
})

export type SheetSection = z.infer<typeof sheetSectionSchema>
export type Calls = z.infer<typeof callsSchema>
export type Sheet = z.infer<typeof sheetSchema>
