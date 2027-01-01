import { create } from 'zustand'
import { resultSchema, type Result } from '../types/result'
import { syncedList } from '../storage/syncedList'

const saved = syncedList('results', resultSchema)

type Results = {
  // Oldest first.
  results: Result[]
  // Both return false if the browser refused to save.
  add: (result: Result) => boolean
  remove: (id: string) => boolean
}

export const useResults = create<Results>()((set) => {
  function keep(results?: Result[]): boolean {
    if (results) set({ results })
    return results !== undefined
  }

  return {
    results: saved.read(),
    add: (result) => keep(saved.put(result)),
    remove: (id) => keep(saved.remove(id)),
  }
})

saved.watch((results) => useResults.setState({ results }))
