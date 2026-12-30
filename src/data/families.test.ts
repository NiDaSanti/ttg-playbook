import { expect, test } from 'vitest'
import { FORMATS } from '../engine/league'
import type { Play } from '../types/play'
import { bookOf } from './book'
import { FAMILIES, familyOf, findFamily, findPlays } from './families'

const own: Play = { id: 'mine', version: 1, name: 'Our Special', category: 'defense', players: [] }
const book = bookOf([own], 11, 'pro')
const plays = book.pages.map(({ play }) => play)
const folderOf = (name: string) => familyOf(plays.find((play) => play.name === name)!).id

test.each(FORMATS)('every play for $name has a folder on its own side', ({ id, league }) => {
  const all = bookOf([], league.playersPerSide, id).pages.map(({ play }) => play)
  expect(all.filter((play) => findFamily(play)?.category !== play.category).map(({ name }) => name)).toEqual([])
})

test.each(FORMATS)('no folder for $name is a wall of plays', ({ id, league }) => {
  const all = bookOf([], league.playersPerSide, id).pages.map(({ play }) => familyOf(play).title)
  const biggest = Math.max(...FAMILIES.map(({ title }) => all.filter((name) => name === title).length))
  expect(biggest).toBeLessThanOrEqual(16)
})

test('plays go where a coach would look for them', () => {
  expect(folderOf('Tush Push')).toBe('inside-runs')
  expect(folderOf('Pistol Wing Counter')).toBe('misdirection')
  expect(folderOf('Shotgun RB Screen')).toBe('quick-passes')
  expect(folderOf('Shotgun Four Verts')).toBe('deep-passes')
  expect(folderOf('Corner Blitz')).toBe('secondary-blitzes')
  expect(folderOf('2-Man')).toBe('man')
  expect(folderOf('Tampa 2')).toBe('two-deep')
  expect(folderOf('Fake Field Goal')).toBe('field-goals')
  expect(folderOf('Our Special')).toBe('my-defense')
})

test("a folder's plays are on pages next to each other", () => {
  const order = plays.map((play) => familyOf(play).id)
  const runs = order.filter((id, i) => id !== order[i - 1])
  expect(runs.length).toBe(new Set(runs).size)
})

test('search finds every word, in the play or its folder', () => {
  const names = (typed: string) => findPlays(plays, typed).map(({ name }) => name)
  expect(names('trips DAGGER')).toEqual([])
  expect(names('left dagger')).toEqual([])
  expect(names('dagger')).toEqual(['Empty Dagger'])
  expect(names('misdirection wing')).toEqual(['Pistol Wing Counter'])
  expect(names('our')).toContain('Our Special')
  expect(names('zzz')).toEqual([])
})
