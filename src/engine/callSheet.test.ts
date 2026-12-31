import { expect, test } from 'vitest'
import { playsFor } from '../data/book'
import { plays } from '../data/plays'
import { NO_CALLS, addCall, fillCalls, moveCall, removeCall, sectionAt, sectionsFor, withoutMissing } from './callSheet'
import { FORMATS } from './league'

const fill = { plays, side: 'offense' as const, starred: [], own: [], results: [], firstDown: 10 }

test('a play keeps its number, and a new one doesn’t take one that was given up', () => {
  let calls = addCall(addCall(addCall(NO_CALLS, 'first', 'a'), 'first', 'b'), 'long', 'c')
  calls = addCall(calls, 'short', 'a')
  expect(calls.numbers).toEqual({ a: 1, b: 2, c: 3 })
  calls = removeCall(calls, 'first', 'b')
  expect(calls.numbers).toEqual({ a: 1, c: 3 })
  // Still on the sheet somewhere else.
  expect(removeCall(calls, 'first', 'a').numbers).toEqual({ a: 1, c: 3 })
  expect(addCall(calls, 'long', 'd').numbers).toEqual({ a: 1, c: 3, d: 4 })
  expect(addCall(calls, 'short', 'a')).toEqual(calls)
})

test('calls move up and down, and stop at the ends', () => {
  const calls = addCall(addCall(NO_CALLS, 'openers', 'a'), 'openers', 'b')
  const moved = moveCall(calls, 'openers', 'b', -1)
  expect([moved.sections.openers, moved.numbers]).toEqual([['b', 'a'], { a: 1, b: 2 }])
  expect(moveCall(calls, 'openers', 'b', 1)).toBe(calls)
})

test('a deleted play comes off the sheet', () => {
  const calls = addCall(addCall(addCall(NO_CALLS, 'first', 'gone'), 'long', 'gone'), 'first', 'slant')
  expect(withoutMissing(calls, plays)).toEqual({ numbers: { slant: 2 }, sections: { first: ['slant'], long: [] } })
})

test.each(FORMATS)('it can fill a whole sheet in $name', ({ id, league }) => {
  const book = playsFor(league.playersPerSide, [], id)
  for (const side of ['offense', 'defense'] as const) {
    const calls = fillCalls(NO_CALLS, { ...fill, plays: book, side, firstDown: league.firstDown })
    const choices = book.filter(({ category }) => category === side).length
    for (const { section, size } of sectionsFor(side, league.firstDown)) {
      const ids = calls.sections[section]!
      expect([section, ids.length, new Set(ids).size]).toEqual([section, Math.min(size, choices), Math.min(size, choices)])
      expect(ids.every((play) => book.some((option) => option.id === play && option.category === side))).toBe(true)
    }
    const numbers = Object.values(calls.numbers)
    expect([...numbers].sort((a, b) => a - b)).toEqual(numbers.map((_, i) => i + 1))
  }
})

test('filling leaves the coach’s picks alone, and likes what they starred', () => {
  const picked = addCall(NO_CALLS, 'first', 'power')
  const calls = fillCalls(picked, { ...fill, starred: ['shotgun-mesh'] })
  expect(calls.sections.first).toEqual(['power'])
  expect(calls.numbers.power).toBe(1)
  expect(Object.values(calls.sections).flat()).toContain('shotgun-mesh')
})

test('openers mix runs and passes', () => {
  const calls = fillCalls(NO_CALLS, { ...fill, plays: playsFor(11, []) })
  const kinds = new Set(calls.sections.openers!.map((id) => playsFor(11, []).find((play) => play.id === id)!.kind))
  expect(kinds.size).toBeGreaterThan(1)
})

test('the down picks the part of the sheet', () => {
  expect(sectionAt({ down: 3, distance: 1, redZone: false }, 10)).toBe('short')
  expect(sectionAt({ down: 3, distance: 9, redZone: false }, 10)).toBe('long')
  expect(sectionAt({ down: 1, distance: 10, redZone: true }, 10)).toBe('red-zone')
})

test.each(FORMATS)('what it picks for a down is good on that down in $name', ({ id, league }) => {
  const book = playsFor(league.playersPerSide, [], id)
  for (const side of ['offense', 'defense'] as const) {
    const calls = fillCalls(NO_CALLS, { ...fill, plays: book, side, firstDown: league.firstDown, starred: ['power', 'shotgun-mesh'] })
    for (const situation of ['first', 'short', 'medium', 'long', 'red-zone'] as const) {
      const suited = book.filter(({ category, goodOn }) => category === side && goodOn?.includes(situation)).length
      const picked = calls.sections[situation]!.map((play) => book.find((option) => option.id === play)!)
      const right = picked.filter(({ goodOn }) => goodOn?.includes(situation)).length
      expect([situation, right]).toEqual([situation, Math.min(suited, picked.length)])
    }
  }
})
