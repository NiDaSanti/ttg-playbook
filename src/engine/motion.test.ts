import { describe, expect, test } from 'vitest'
import type { Player } from '../types/play'
import { playDuration, positionAt, stopPlayersAt } from './motion'

const player: Player = {
  id: 'x',
  label: 'X',
  side: 'offense',
  group: 'WR',
  start: { x: 8, y: 0 },
  path: [
    { x: 8, y: 0, time: 0 },
    { x: 8, y: 4, time: 1 },
    { x: 14, y: 8, time: 3 },
  ],
}

describe('positionAt', () => {
  test.each([
    ['before the snap', -1, { x: 8, y: 0 }],
    ['at the snap', 0, { x: 8, y: 0 }],
    ['halfway up the stem', 0.5, { x: 8, y: 2 }],
    ['at the break', 1, { x: 8, y: 4 }],
    ['halfway through the slant', 2, { x: 11, y: 6 }],
    ['after the route ends', 10, { x: 14, y: 8 }],
  ])('%s', (_name, time, expected) => {
    expect(positionAt(player, time)).toEqual(expected)
  })

  test('a player with no path stands still', () => {
    expect(positionAt({ ...player, path: [] }, 2)).toEqual(player.start)
  })
})

test('a player in motion reaches his start at the snap', () => {
  const mover = { ...player, motion: { x: 4, y: 0, seconds: 2 } }
  expect(positionAt(mover, -5)).toEqual({ x: 4, y: 0 })
  expect(positionAt(mover, -1)).toEqual({ x: 6, y: 0 })
  expect(positionAt(mover, 0)).toEqual({ x: 8, y: 0 })
})

test('playDuration is the latest path time', () => {
  const still = { ...player, id: 'c', path: [] }
  const play = { id: 'p', version: 1, name: 'P', category: 'offense' as const, players: [still, player] }
  expect(playDuration(play)).toBe(3)
  expect(playDuration({ ...play, players: [still] })).toBe(0)
})

test('stopPlayersAt cuts a path where the player is at that moment', () => {
  const [stopped] = stopPlayersAt([player], 2)
  expect(stopped.path).toEqual([
    { x: 8, y: 0, time: 0 },
    { x: 8, y: 4, time: 1 },
    { x: 11, y: 6, time: 2 },
  ])
  expect(stopPlayersAt([player])).toEqual([player])
})
