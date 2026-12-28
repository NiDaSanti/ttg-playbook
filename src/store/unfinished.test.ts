import { beforeEach, expect, test, vi } from 'vitest'
import { newDraft } from '../engine/draft'
import { createPlayer } from '../engine/draft'
import { dropUnfinished, findUnfinished, keepUnfinished } from './unfinished'

const draft = (id: string, name = id) => ({ ...newDraft(id), name, players: [createPlayer([], 'WR', { x: 8, y: -1 }, 11)] })

beforeEach(() => {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  })
})

test('the last play that was never saved comes back', () => {
  keepUnfinished(draft('a'))
  keepUnfinished(draft('b'))
  keepUnfinished(draft('a', 'Newer'))
  expect(findUnfinished(undefined, [])?.name).toBe('Newer')
  dropUnfinished('a')
  expect(findUnfinished(undefined, [])?.id).toBe('b')
})

test('changes to a saved play only come back on that play', () => {
  keepUnfinished(draft('a', 'Changed'))
  expect(findUnfinished(undefined, [draft('a')])).toBeUndefined()
  expect(findUnfinished('a', [draft('a')])?.name).toBe('Changed')
  expect(findUnfinished('b', [draft('a')])).toBeUndefined()
})

test('only the last few are kept, and an empty field never is offered', () => {
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) keepUnfinished(draft(id))
  expect(findUnfinished('a', [])).toBeUndefined()
  expect(findUnfinished('b', [])).toBeDefined()
  keepUnfinished(newDraft('empty'))
  expect(findUnfinished(undefined, [])?.id).toBe('f')
})
