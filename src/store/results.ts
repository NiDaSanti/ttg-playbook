import { create } from 'zustand'
import { resultSchema, type Result } from '../types/result'
import { savedList } from '../storage/savedList'

const saved = savedList('results', resultSchema)

type Results = {
  // Oldest first.
  results: Result[]
  // Both return false if the browser refused to save.
  add: (result: Result) => boolean
  remove: (id: string) => boolean
}

export const useResults = create<Results>()((set) => {
  function change(update: (results: Result[]) => Result[]): boolean {
    const results = saved.change(update)
    if (results) set({ results })
    return results !== undefined
  }

  return {
    results: saved.read(),
    add: (result) => change((results) => [...results, result]),
    remove: (id) => change((results) => results.filter((result) => result.id !== id)),
  }
})

saved.watch((results) => useResults.setState({ results }))
