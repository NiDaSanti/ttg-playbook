import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { gameSchema } from '../types/game'

const saved = new Map<string, string>()
beforeEach(() => {
  vi.resetModules()
  saved.clear()
  vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) })
})
afterEach(() => void vi.unstubAllGlobals())

test('every change is dated, and saving again replaces instead of adding', async () => {
  const { syncedList } = await import('./syncedList')
  const list = syncedList('games', gameSchema)
  list.put({ id: 'a', sheet: 'school', at: '' })
  const after = list.put({ id: 'a', sheet: 'school', opponent: 'Tigers', at: '' })!
  expect(after).toMatchObject([{ id: 'a', opponent: 'Tigers' }])
  expect(Date.parse(after[0].changedAt!)).toBeGreaterThan(0)
})

test('a delete leaves a note, so another device can’t bring it back', async () => {
  const { syncedList, readDeleted } = await import('./syncedList')
  const list = syncedList('games', gameSchema)
  list.put({ id: 'a', sheet: 'school', at: '' })
  expect(list.remove('a')).toEqual([])
  expect(readDeleted()).toMatchObject([{ list: 'games', id: 'a' }])
})
