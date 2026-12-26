import { beforeEach, expect, test, vi } from 'vitest'
import { newDraft } from '../engine/draft'

let saved: Map<string, string>

beforeEach(() => {
  saved = new Map()
  vi.resetModules()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  })
})

const load = async () => (await import('./customPlays')).useCustomPlays

test('plays are still there after a reload, and saving again replaces them', async () => {
  const first = await load()
  first.getState().save({ ...newDraft('a'), name: 'One' })
  first.getState().save({ ...newDraft('a'), name: 'Two' })
  vi.resetModules()
  const reloaded = await load()
  expect(reloaded.getState().drafts.map((draft) => draft.name)).toEqual(['Two'])
  reloaded.getState().remove('a')
  expect(reloaded.getState().drafts).toEqual([])
})

test('plays saved before descriptions and hot receivers still load', async () => {
  const player = { id: 'p1', label: 'X', side: 'offense', group: 'WR', start: { x: 8, y: -1 }, points: [], pathType: 'route', speed: 'normal' }
  saved.set('ttg-my-plays', JSON.stringify([{ id: 'old', name: 'Old', category: 'offense', players: [player] }]))
  const [draft] = (await load()).getState().drafts
  expect([draft.description, draft.players[0].hot]).toEqual(['', false])
})

test('unreadable plays are backed up, and good ones still load', async () => {
  const raw = JSON.stringify([newDraft('good'), { id: 'bad' }])
  saved.set('ttg-my-plays', raw)
  expect((await load()).getState().drafts.map((draft) => draft.id)).toEqual(['good'])
  expect(saved.get('ttg-my-plays-backup')).toBe(raw)
})

test('reports when the browser refuses to save', async () => {
  const store = await load()
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => {
      throw new Error('full')
    },
  })
  expect(store.getState().save(newDraft('a'))).toBe(false)
  expect(store.getState().drafts).toEqual([])
})
