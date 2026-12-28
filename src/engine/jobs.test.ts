import { describe, expect, test } from 'vitest'
import { plays } from '../data/plays'
import type { Play, Player } from '../types/play'
import { jobOf, jobsOf, positionName } from './jobs'

test.each(plays)('$name gives all 11 players a written job', (play) => {
  const players = jobsOf(play).flatMap((job) => job.players)
  expect(players).toHaveLength(11)
  expect(players.every((player) => player.job)).toBe(true)
})

test('neighbors with the same job share a line', () => {
  const slant = plays.find((play) => play.id === 'slant')!
  const line = jobsOf(slant).find((job) => job.text === 'Pass block.')
  expect(line?.players.map((player) => player.label).join('')).toBe('TGCGT')
})

test('positions are named, with sides for twins', () => {
  const { players } = plays.find((play) => play.id === 'slant')!
  const name = (id: string) => positionName(players.find((player) => player.id === id)!, players)
  expect([name('lt'), name('rg'), name('c'), name('x'), name('rb')]).toEqual([
    'Left tackle', 'Right guard', 'Center', 'Receiver', 'Running back',
  ])
})

describe("a coach's own play is read from the drawing", () => {
  const job = (changes: Partial<Player>, points: [number, number][]) => {
    const player: Player = {
      id: 'p', label: 'X', side: 'offense', group: 'WR',
      start: { x: points[0][0], y: points[0][1] },
      path: points.map(([x, y], time) => ({ x, y, time })),
      ...changes,
    }
    const play: Play = { id: 'a', version: 1, name: 'A', category: 'offense', players: [player] }
    return jobOf(player, play)
  }
  test.each([
    [{}, [[8, -1], [8, 5], [15, 10]], 'Slant route. Run up to 5 yards, then break inside to 10 yards.'],
    [{}, [[45, -1], [45, 9], [50, 17]], 'Corner route. Run up to 9 yards, then break outside to 17 yards.'],
    [{}, [[8, -1], [8, 11], [9, 9]], 'Curl route. Run up to 11 yards, then come back inside to 9 yards.'],
    [{ group: 'QB' }, [[26.65, -5], [26.65, -7]], 'Drop back 2 yards.'],
    [{ pathType: 'block' }, [[24, -1], [32, 4]], 'Pull right and block.'],
    [{ side: 'defense', group: 'LB' }, [[35, 2], [28, -6]], 'Rush the quarterback.'],
    [{ side: 'defense', group: 'DB' }, [[8, 7], [10, 18]], 'Cover the left, 18 yards deep.'],
    [{ group: 'OL' }, [[24, -1]], 'Pass block.'],
  ] as [Partial<Player>, [number, number][], string][])('%o along %j', (changes, points, expected) => {
    expect(job(changes, points)).toBe(expected)
  })
})
