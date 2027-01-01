import { expect, test } from 'vitest'
import { plays } from '../../data/plays'
import { fillCalls, NO_CALLS, sectionsFor } from '../../engine/callSheet'
import type { PrintOptions } from '../../store/print'
import { pagesOf, type Half } from './paper'

const half = (side: Half['side']): Half => ({
  side,
  sections: sectionsFor(side, 10),
  calls: fillCalls(NO_CALLS, { plays, side, starred: [], own: [], results: [], firstDown: 10 }),
})
const halves = [half('offense'), half('defense')]
const options: PrintOptions = { both: false, color: true, pictures: true, cards: 'names', size: 'adult' }
const wrist = (changes: Partial<PrintOptions>, position?: string) => pagesOf('wrist', halves, plays, { ...options, ...changes }, position)
const numbersOf = (cards: ReturnType<typeof wrist>[number]['cards']) => cards!.flatMap(({ rows }) => rows.map(({ number }) => number))
const every = Object.values(halves[0].calls.numbers).sort((a, b) => a - b)

test('every call is on the wristbands once, however they’re printed', () => {
  for (const cards of ['names', 'pictures'] as const) {
    for (const size of ['adult', 'youth'] as const) {
      const all = wrist({ cards, size }).flatMap((page) => page.cards!)
      expect(numbersOf(all.filter(({ key }) => key.startsWith('0 ')))).toEqual(every)
    }
  }
})

test('a player’s wristband only has the plays they’re in, and fills the page with copies', () => {
  const [page, ...more] = wrist({ cards: 'jobs' }, 'Q')
  expect(more).toHaveLength(0)
  expect(new Set(page.cards!.map(({ label }) => label))).toEqual(new Set(['Q']))
  expect(numbersOf(page.cards!.filter(({ key }) => key.startsWith('0 ')))).toEqual(every)
  const back = wrist({ cards: 'jobs' }, 'F').flatMap(({ cards }) => cards!)
  expect(back.flatMap(({ rows }) => rows).every(({ play }) => play.players.some(({ label, side }) => label === 'F' && side === 'offense'))).toBe(true)
  // A position nobody plays, like after switching sides, means everyone.
  expect(wrist({ cards: 'jobs' }, 'zzz').length).toBeGreaterThan(1)
})

test('both sides never share a page', () => {
  expect(pagesOf('sheet', halves, plays, { ...options, both: true }).map(({ half: { side } }) => side)).toEqual(['offense', 'defense'])
  for (const { cards } of wrist({ both: true, cards: 'jobs' })) expect(new Set(cards!.map(({ side }) => side)).size).toBe(1)
})
