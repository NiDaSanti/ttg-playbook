import { expect, test } from 'vitest'
import { playsFor } from '../data/book'
import { plays } from '../data/plays'
import { FORMATS } from './league'
import { NOT_IN, positionsOn, wristJob } from './wristband'

const find = (id: string) => plays.find((play) => play.id === id)!

test('each player’s wristband says what they do', () => {
  const slant = find('slant')
  expect(wristJob('X', slant)).toBe('Slant')
  expect(wristJob('H', slant)).toBe('Flat')
  expect(wristJob('Q', slant)).toBe('Look X, Z')
  expect(wristJob('G', slant)).toBe('Pass block')
  expect(wristJob('R', find('toss-sweep'))).toMatch(/^Run (left|right)$/)
  expect(wristJob('Q', find('power'))).toBe('Give to R')
  expect(wristJob('R', find('play-action-post'))).toBe('Fake run')
  expect(wristJob('nobody', slant)).toBe(NOT_IN)
})

test('every position on every kind of football’s plays has a job that fits on a wristband', () => {
  for (const { league } of FORMATS) {
    const all = playsFor(league.playersPerSide, [], league.format)
    for (const side of ['offense', 'defense'] as const) {
      const mine = all.filter(({ category }) => category === side)
      const positions = positionsOn(mine, side)
      expect(new Set(positions.map(({ label }) => label)).size).toBe(positions.length)
      for (const { label } of positions) {
        const jobs = mine.map((play) => wristJob(label, play))
        for (const job of jobs) expect(job.length, `${label}: ${job}`).toBeLessThanOrEqual(30)
        expect(jobs.some((job) => job !== NOT_IN), label).toBe(true)
      }
    }
  }
})
