import { beforeEach, expect, test, vi } from 'vitest'
import { FEATURES, PLANS, planOf, playsLeft } from './plans'

let saved: Map<string, string>

beforeEach(() => {
  saved = new Map()
  vi.resetModules()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  })
})

async function start() {
  const { practice } = await import('./practice')
  const { useAccount, watchAccount } = await import('../store/account')
  watchAccount()
  return { practice, now: () => useAccount.getState() }
}

test('a coach signs in, names their team, and is still signed in after a reload', async () => {
  const { practice, now } = await start()
  expect(now()).toEqual({ account: undefined, isKnown: true })
  await practice.openLink!('coach@example.com')
  expect(now().account).toMatchObject({ email: 'coach@example.com', plan: 'free' })
  await practice.nameTeam('Tigers')
  vi.resetModules()
  expect((await start()).now().account?.team).toBe('Tigers')
})

test('signing out leaves the plays where they are', async () => {
  saved.set('ttg-my-plays', '[1]')
  const { practice, now } = await start()
  await practice.openLink!('coach@example.com')
  await practice.signOut()
  expect(now().account).toBeUndefined()
  expect(saved.get('ttg-my-plays')).toBe('[1]')
})

test('nobody can name a team or pay without signing in', async () => {
  const { practice, now } = await start()
  expect([await practice.nameTeam('Tigers'), await practice.pay('team')]).toEqual([false, false])
  expect(now().account).toBeUndefined()
})

test('a saved account that makes no sense is signed out, not a crash', async () => {
  saved.set('ttg-account', '{"id":"a","plan":"gold"}')
  expect((await start()).now()).toEqual({ account: undefined, isKnown: true })
})

test('only Free has a limit, and going past it never goes below none left', () => {
  expect([0, 10, 25].map((drawn) => playsLeft(planOf('free'), drawn))).toEqual([10, 0, 0])
  expect(playsLeft(planOf('team'), 500)).toBe(Infinity)
})

test('the table of plans says the same limit the plans have', () => {
  const row = FEATURES.find(({ name }) => name === 'Plays you draw')!
  expect(row.in).toEqual(PLANS.map(({ plays }) => (plays === undefined ? 'No limit' : String(plays))))
})
