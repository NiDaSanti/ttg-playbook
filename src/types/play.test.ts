import { describe, expect, test } from 'vitest'
import { pathPointSchema, playerSchema, playSchema, type Play, type Player } from './play'

const receiver: Player = {
  id: 'x',
  label: 'X',
  side: 'offense',
  group: 'WR',
  start: { x: 8, y: 0 },
  path: [
    { x: 8, y: 0, time: 0 },
    { x: 8, y: 3, time: 0.6 },
    { x: 14, y: 7, time: 1.6 },
  ],
}

const slant: Play = {
  id: 'slant',
  version: 1,
  name: 'Slant',
  category: 'offense',
  players: [receiver],
}

describe('pathPointSchema', () => {
  test.each(receiver.path)('accepts slant point at $time s', (point) => {
    expect(pathPointSchema.safeParse(point).success).toBe(true)
  })

  test.each([
    ['x past the sideline', { x: 60, y: 0, time: 0 }],
    ['y too far downfield', { x: 8, y: 250, time: 0 }],
    ['negative time', { x: 8, y: 0, time: -1 }],
    ['missing time', { x: 8, y: 0 }],
  ])('rejects %s', (_name, point) => {
    expect(pathPointSchema.safeParse(point).success).toBe(false)
  })
})

describe('playerSchema', () => {
  test('accepts a player who stands still', () => {
    expect(playerSchema.safeParse({ ...receiver, path: [] }).success).toBe(true)
  })

  test('rejects a path that does not begin at the start position', () => {
    const player = { ...receiver, start: { x: 10, y: 0 } }
    expect(playerSchema.safeParse(player).success).toBe(false)
  })

  test('rejects path times that do not increase', () => {
    const path = [receiver.path[0], receiver.path[2], receiver.path[1]]
    expect(playerSchema.safeParse({ ...receiver, path }).success).toBe(false)
  })
})

describe('playSchema', () => {
  test('accepts a play, with or without beats', () => {
    expect(playSchema.safeParse(slant).success).toBe(true)
    expect(playSchema.safeParse({ ...slant, beats: 'sam-edge' }).success).toBe(true)
  })

  test('only accepts a hot receiver who is in the play and can catch', () => {
    const guard = { ...receiver, id: 'lg', group: 'OL' }
    const players = [receiver, guard]
    const accepts = (hotReceiver: string) =>
      playSchema.safeParse({ ...slant, players, hotReceiver }).success
    expect([accepts('x'), accepts('lg'), accepts('nobody')]).toEqual([true, false, false])
  })

  test('rejects duplicate player ids', () => {
    const play = { ...slant, players: [receiver, receiver] }
    expect(playSchema.safeParse(play).success).toBe(false)
  })
})
