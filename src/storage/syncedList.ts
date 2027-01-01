import { z } from 'zod'
import type { SavedName } from './keys'
import { savedList } from './savedList'

// A note that something was deleted. Without it, another device would send it right back.
const deletedSchema = z.object({ list: z.string().min(1), id: z.string().min(1), at: z.string() })
const deleted = savedList('deleted', deletedSchema)
export const readDeleted = () => deleted.read()

// A list that's ready to be copied to a server. Every change is dated, so the newest one can win,
// and every delete leaves a note. Both give back the new list, or nothing if the browser refused.
export function syncedList<T extends { id: string; changedAt?: string }>(name: SavedName, schema: z.ZodType<T>) {
  const { read, change, watch } = savedList(name, schema)
  return {
    read,
    watch,
    // Adds it, or replaces the one with the same id.
    put(item: T): T[] | undefined {
      const dated = { ...item, changedAt: new Date().toISOString() }
      return change((list) => (list.some(({ id }) => id === item.id) ? list.map((one) => (one.id === item.id ? dated : one)) : [...list, dated]))
    },
    remove(id: string): T[] | undefined {
      const list = change((before) => before.filter((one) => one.id !== id))
      if (list) deleted.change((notes) => [...notes.filter((note) => note.list !== name || note.id !== id), { list: name, id, at: new Date().toISOString() }])
      return list
    },
  }
}
