import { beforeEach, expect, test, vi } from 'vitest'
import { KEYS, type SavedName } from './keys'
import { upgrade, type Disk } from './upgrades'

const keep = (start: Partial<Record<SavedName, string>> = {}) => {
  const saved = new Map(Object.entries(start))
  const disk: Disk = { read: (name) => saved.get(name) ?? null, write: (name, value) => !!saved.set(name, value) }
  return { saved, disk }
}
const add = (letter: string) => (disk: Disk) => disk.write('plays', (disk.read('plays') ?? '') + letter)

beforeEach(() => vi.resetModules())

// If this fails, a name was changed and people would lose what they saved under the old one.
test('things are still saved under the names people already have', () => {
  expect(KEYS).toMatchObject({
    plays: 'ttg-my-plays', formations: 'ttg-my-formations', routes: 'ttg-my-routes', results: 'ttg-results', reps: 'ttg-reps',
    badges: 'ttg-badges', league: 'ttg-league', starred: 'ttg-starred', unfinished: 'ttg-unfinished', mySpot: 'ttg-my-spot', theme: 'ttg-theme',
    sheets: 'ttg-sheets', teammates: 'ttg-teammates', games: 'ttg-games', gameEvents: 'ttg-game-events', tracking: 'ttg-tracking', deleted: 'ttg-deleted', practice: 'ttg-practice', game: 'ttg-game', print: 'ttg-print', account: 'ttg-account', look: 'ttg-look', sky: 'ttg-sky', sound: 'ttg-sound',
  })
  expect(new Set(Object.values(KEYS)).size).toBe(Object.keys(KEYS).length)
})

test('each upgrade runs once, in order', () => {
  const { saved, disk } = keep({ plays: '' })
  upgrade(disk, [add('a')])
  upgrade(disk, [add('a'), add('b'), add('c')])
  upgrade(disk, [add('a'), add('b'), add('c')])
  expect(saved.get('plays')).toBe('abc')
  expect(saved.get('version')).toBe('4')
})

test('an upgrade that fails is tried again next time, and nothing after it runs', () => {
  const { saved, disk } = keep()
  const broken = () => { throw new Error('no') }
  upgrade(disk, [add('a'), broken, add('c')])
  expect([saved.get('plays'), saved.get('version')]).toEqual(['a', '2'])
  upgrade(disk, [add('a'), add('b'), add('c')])
  expect(saved.get('plays')).toBe('abc')
})

test('a play saved in another tab shows up here', async () => {
  const saved = new Map<string, string>()
  const listeners: ((event: { key: string | null }) => void)[] = []
  vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) })
  vi.stubGlobal('window', { addEventListener: (_: string, listener: (typeof listeners)[number]) => listeners.push(listener) })
  const { useCustomPlays } = await import('../store/customPlays')
  const { newDraft } = await import('../engine/draft')
  saved.set(KEYS.plays, JSON.stringify([newDraft('other')]))
  listeners.forEach((listener) => listener({ key: KEYS.results }))
  expect(useCustomPlays.getState().drafts).toEqual([])
  listeners.forEach((listener) => listener({ key: KEYS.plays }))
  expect(useCustomPlays.getState().drafts.map(({ id }) => id)).toEqual(['other'])
  vi.unstubAllGlobals()
})

test('a saved play says when it was saved', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
  const { useCustomPlays } = await import('../store/customPlays')
  const { newDraft } = await import('../engine/draft')
  useCustomPlays.getState().save(newDraft('a'))
  expect(Date.parse(useCustomPlays.getState().drafts[0].savedAt!)).toBeGreaterThan(0)
  vi.unstubAllGlobals()
})
