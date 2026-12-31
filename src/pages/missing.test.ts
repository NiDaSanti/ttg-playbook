import { afterEach, expect, test, vi } from 'vitest'
import { isMissingPage, shouldReload } from './missing'

afterEach(() => vi.unstubAllGlobals())

test('a page that didn’t download isn’t mixed up with a page that broke', () => {
  for (const said of ['Failed to fetch dynamically imported module: https://x/a.js', 'error loading dynamically imported module', 'Importing a module script failed.']) {
    expect(isMissingPage(new TypeError(said))).toBe(true)
  }
  expect(isMissingPage(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false)
  expect(isMissingPage('no')).toBe(false)
})

test('it reloads by itself once, and never when offline', () => {
  const visit = (type: string, onLine: boolean) => {
    vi.stubGlobal('performance', { getEntriesByType: () => [{ type }] })
    vi.stubGlobal('navigator', { onLine })
    return shouldReload()
  }
  expect(visit('navigate', true)).toBe(true)
  expect(visit('reload', true)).toBe(false)
  expect(visit('navigate', false)).toBe(false)
})
