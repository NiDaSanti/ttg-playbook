import type { z } from 'zod'
import { disk } from './disk'
import type { SavedName } from './keys'

// One saved thing that isn't a list, like the league.
export function savedOne<T>(name: SavedName, schema: z.ZodType<T>) {
  return {
    // Undefined when there isn't one, or it can't be read.
    read(): T | undefined {
      try {
        return schema.safeParse(JSON.parse(disk.read(name) ?? 'null')).data
      } catch {
        return undefined
      }
    },
    write: (value: T): boolean => disk.write(name, JSON.stringify(value)),
  }
}
