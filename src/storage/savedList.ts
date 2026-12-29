import type { z } from 'zod'
import { log } from '../log'
import { backUp, disk, watch } from './disk'
import { KEYS, type SavedName } from './keys'

// A list of saved things, like plays or results. Each one is checked as it's read.
export function savedList<T>(name: SavedName, schema: z.ZodType<T>) {
  function read(): T[] {
    const raw = disk.read(name)
    if (raw === null) return []
    try {
      const saved: unknown = JSON.parse(raw)
      const items: unknown[] = Array.isArray(saved) ? saved : [saved]
      const list = items.flatMap((item) => {
        const result = schema.safeParse(item)
        return result.success ? [result.data] : []
      })
      if (list.length < items.length) backUp(name, raw)
      return list
    } catch {
      backUp(name, raw)
      return []
    }
  }

  // Reads storage again first, in case another tab saved something. Gives back the new list, or
  // nothing if the browser refused to save.
  function change(update: (list: T[]) => T[]): T[] | undefined {
    const list = update(read())
    if (!disk.write(name, JSON.stringify(list))) return undefined
    log('listSaved', { list: KEYS[name], items: list.length })
    return list
  }

  return { read, change, watch: (onChange: (list: T[]) => void) => watch(name, () => onChange(read())) }
}
