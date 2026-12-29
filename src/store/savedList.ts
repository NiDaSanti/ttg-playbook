import type { z } from 'zod'
import { log } from '../log'

// A list kept in this browser only, until there are accounts.
export function savedList<T>(key: string, schema: z.ZodType<T>) {
  // Keeps items we can't read, so the next save doesn't wipe them out.
  function backUp(raw: string) {
    log('itemsUnreadable', { list: key })
    try {
      localStorage.setItem(`${key}-backup`, raw)
    } catch {
      // Storage is full or blocked. Nothing more to do.
    }
  }

  function read(): T[] {
    let raw: string | null = null
    try {
      raw = localStorage.getItem(key)
      if (raw === null) return []
      const saved: unknown = JSON.parse(raw)
      const items: unknown[] = Array.isArray(saved) ? saved : [saved]
      const list = items.flatMap((item) => {
        const result = schema.safeParse(item)
        return result.success ? [result.data] : []
      })
      if (list.length < items.length) backUp(raw)
      return list
    } catch {
      if (raw !== null) backUp(raw)
      return []
    }
  }

  // Returns false if the browser refused to save.
  function write(list: T[]): boolean {
    try {
      localStorage.setItem(key, JSON.stringify(list))
      log('listSaved', { list: key, items: list.length })
      return true
    } catch {
      log('saveRefused', { list: key })
      return false
    }
  }

  return { read, write }
}
