import { describe, expect, test } from 'vitest'
import type { DraftPlayer } from '../types/draft'
import { playSchema } from '../types/play'
import { createPlayer, draftToPlay, findTarget, movePlayer, newDraft, snapToField, timedPath } from './draft'

const receiver: DraftPlayer = {
  ...createPlayer([], 'WR', { x: 8, y: -1 }),
  points: [
    { x: 8, y: 5 },
    { x: 16, y: 11 },
  ],
}

test('snapToField rounds to half yards and stays on screen', () => {
  expect(snapToField({ x: 8.2, y: -1.3 })).toEqual({ x: 8, y: -1.5 })
  expect(snapToField({ x: -20, y: 90 })).toEqual({ x: 1, y: 39 })
  expect(snapToField({ x: 8, y: 90 }, { back: -10, front: 25 })).toEqual({ x: 8, y: 24 })
})

describe('timedPath', () => {
  test('times come from distance and speed', () => {
    expect(timedPath(receiver).map((point) => point.time)).toEqual([0, 1, 2.67])
    expect(timedPath({ ...receiver, speed: 'slow' }).map((point) => point.time)).toEqual([0, 1.5, 4])
  })

  test('skips repeated points and leaves still players without a path', () => {
    const { start } = receiver
    expect(timedPath({ ...receiver, points: [start, { x: 8, y: 5 }, { x: 8, y: 5 }] })).toHaveLength(2)
    expect(timedPath({ ...receiver, points: [start] })).toEqual([])
  })
})

test('a draft becomes a valid play', () => {
  const play = draftToPlay({ ...newDraft('custom-1'), players: [{ ...receiver, label: ' ' }] })
  expect(playSchema.safeParse(play).success).toBe(true)
})

test('createPlayer hands out unused labels and ids', () => {
  const z = createPlayer([receiver], 'WR', { x: 45, y: -1 })
  expect([receiver.label, z.label]).toEqual(['X', 'Z'])
  expect(z.id).not.toBe(receiver.id)
})

test('linemen placed left to right are labeled T G C G T', () => {
  const line: DraftPlayer[] = []
  for (const x of [22.5, 24.5, 26.5, 28.5, 30.5]) line.push(createPlayer(line, 'OL', { x, y: -1 }))
  expect(line.map((player) => player.label).join(' ')).toBe('T G C G T')
})

test('moving a player carries his path along', () => {
  const moved = movePlayer(receiver, { x: 10, y: -2 })
  expect(moved.points).toEqual([
    { x: 10, y: 4 },
    { x: 18, y: 10 },
  ])
})

describe('findTarget', () => {
  const guard = { ...createPlayer([receiver], 'OL', { x: 10, y: -1 }) }

  test('picks the nearest player in range', () => {
    expect(findTarget([receiver, guard], null, { x: 9.4, y: -1 }, 2)?.player.id).toBe(guard.id)
    expect(findTarget([receiver, guard], null, { x: 30, y: 0 }, 2)).toBeNull()
  })

  test('only the selected player has path points to grab', () => {
    const at = { x: 8, y: 5 }
    expect(findTarget([receiver], null, at, 1)).toBeNull()
    expect(findTarget([receiver], receiver.id, at, 1)?.pointIndex).toBe(0)
  })
})
