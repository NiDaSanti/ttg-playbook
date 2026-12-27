import { expect, test } from 'vitest'
import type { Play } from '../types/play'
import { bookOf } from './book'
import { plays } from './plays'

test('every play has one page, numbered in order', () => {
  const { pages } = bookOf([])
  expect(new Set(pages.map(({ play }) => play.id)).size).toBe(plays.length)
  expect(pages.map(({ number }) => number)).toEqual(plays.map((_, i) => i + 1))
})

test("a coach's plays go at the back", () => {
  const own: Play = { id: 'mine', version: 1, name: 'Mine', category: 'offense', players: [] }
  const { pages, sections } = bookOf([own])
  expect(pages.at(-1)).toMatchObject({ play: own, number: plays.length + 1 })
  expect(pages.slice(0, -1).map(({ play }) => play.id)).toEqual(bookOf([]).pages.map(({ play }) => play.id))
  expect(sections.at(-1)).toMatchObject({ title: 'My Offense', category: 'offense' })
})

test("a coach's special teams plays get their own section", () => {
  const punt: Play = { id: 'punt', version: 1, name: 'Punt', category: 'special-teams', players: [] }
  expect(bookOf([punt]).sections.at(-1)).toMatchObject({ title: 'Special Teams', plays: [punt] })
})
