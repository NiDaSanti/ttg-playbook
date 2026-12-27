import { create } from 'zustand'
import { resultSchema, type Result } from '../types/result'
import { savedList } from './savedList'

const saved = savedList('ttg-results', resultSchema)

type Results = {
  // Oldest first.
  results: Result[]
  // Both return false if the browser refused to save.
  add: (result: Result) => boolean
  remove: (id: string) => boolean
}

export const useResults = create<Results>()((set) => {
  // Reads storage again first, in case another tab logged a play.
  function change(update: (results: Result[]) => Result[]): boolean {
    const results = update(saved.read())
    const isSaved = saved.write(results)
    if (isSaved) set({ results })
    return isSaved
  }

  return {
    results: saved.read(),
    add: (result) => change((results) => [...results, result]),
    remove: (id) => change((results) => results.filter((result) => result.id !== id)),
  }
})
