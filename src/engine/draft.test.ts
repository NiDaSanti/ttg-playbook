import { describe, expect, test } from 'vitest'
import type { DraftPlayer } from '../types/draft'
import { playSchema } from '../types/play'
import { plays } from '../data/plays'
import { formationsFor, lineUpIn, FORMATIONS } from '../data/formations'
import { createPlayer, draftToPlay, findTarget, findZone, giveJob, handleOf, movePlayer, newDraft, playToDraft, snapToField, timedPath } from './draft'
import { jobOf } from './jobs'
import { matchUp } from './matchup'
import { zonesOf } from './zones'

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
    expect(findTarget([receiver], receiver.id, at, 1)?.part).toBe(0)
  })
})

describe('defender jobs', () => {
  const backer = createPlayer([], 'LB', { x: 26.5, y: 4.5 })
  const end = createPlayer([backer], 'DL', { x: 21, y: 1 })
  const play = (...players: DraftPlayer[]) =>
    draftToPlay({ ...newDraft('custom-1', undefined, 'defense'), players })

  test('a zone gets a bubble, and he runs to it', () => {
    const zoned = giveJob(backer, 'zone')
    const made = play(zoned)
    expect(zonesOf(made)).toMatchObject([{ playerId: 'p1', center: zoned.zone }])
    expect(made.players[0].path.at(-1)).toMatchObject(zoned.zone!)
    expect(playSchema.safeParse(made).success).toBe(true)
  })

  test('changing the job away and back keeps the zone', () => {
    const zoned = { ...giveJob(backer, 'zone'), zone: { x: 12, y: 8 } }
    expect(zonesOf(play(giveJob(zoned, 'man')))).toEqual([])
    expect(giveJob(giveJob(zoned, 'man'), 'zone').zone).toEqual({ x: 12, y: 8 })
  })

  test('rushers are listed once someone has a job, and older plays stay as they were', () => {
    expect(play(backer, end).rushers).toBeUndefined()
    expect(play(giveJob(backer, 'rush'), end).rushers).toEqual(['p1', 'p2'])
    expect(play(giveJob(backer, 'man'), giveJob(end, 'zone')).rushers).toEqual([])
  })

  test('jobs are put in words', () => {
    const made = play(giveJob(backer, 'man'), giveJob(end, 'rush'))
    expect(made.players.map((player) => jobOf(player, made))).toEqual([
      'Man coverage. Stay with your receiver.',
      expect.stringMatching(/^(Bull rush|Speed rush)\. /),
    ])
  })

  test('a tap in a bubble finds its defender', () => {
    const zoned = giveJob(backer, 'zone')
    const zones = zonesOf(play(zoned))
    expect(findZone([zoned], zones, null, { x: 29, y: 7 })).toMatchObject({ part: 'zone' })
    expect(findZone([zoned], zones, null, { x: 45, y: 7 })).toBeNull()
  })
})

test('the path handle points the way he is going and stays on the field', () => {
  expect(handleOf({ ...receiver, points: [] }, 25)).toEqual({ x: 8, y: 2.5 })
  expect(handleOf(giveJob(createPlayer([], 'DB', { x: 8, y: 7 }), 'zone'), 25)).toBeNull()
  for (const end of [{ x: 1, y: 8 }, { x: 52, y: 8 }, { x: 8, y: 24 }]) {
    const at = handleOf({ ...receiver, points: [end] }, 25)!
    expect(at.x).toBeGreaterThanOrEqual(1)
    expect(at.x).toBeLessThanOrEqual(52.3)
    expect(at.y).toBeLessThanOrEqual(24)
    expect(Math.hypot(at.x - end.x, at.y - end.y)).toBeGreaterThan(2)
  }
})

describe('formations', () => {
  test.each(FORMATIONS)('$teamSize-player $name lines everyone up and keeps the other side', (formation) => {
    const { side, teamSize } = formation
    const other = createPlayer([], side === 'offense' ? 'LB' : 'QB', { x: 26.5, y: 4 })
    const once = lineUpIn([other], formation)
    const twice = lineUpIn(once, formation)
    expect(twice).toHaveLength(teamSize + 1)
    expect(twice[0]).toEqual(other)
    expect(new Set(twice.map(({ id }) => id)).size).toBe(teamSize + 1)
    expect(playSchema.safeParse(draftToPlay({ ...newDraft('a'), players: twice })).success).toBe(true)
  })

  test('a narrow field keeps everyone on it, and the line together', () => {
    const placed = lineUpIn([], FORMATIONS[0], 40)
    expect(placed.every(({ start }) => start.x >= 1 && start.x <= 39)).toBe(true)
    const line = placed.filter(({ group }) => group === 'OL').map(({ start }) => start.x)
    expect(line[4] - line[0]).toBeCloseTo(8, 0)
  })

  test('a made-up team size has none', () => {
    expect(formationsFor('offense', { teamSize: 10 })).toEqual([])
  })
})

test.each(plays)('$name can be copied, drawn on and run', (play) => {
  const copy = draftToPlay(playToDraft(play, 'copy'))
  expect(playSchema.safeParse(copy).success).toBe(true)
  expect(copy.players).toHaveLength(11)
  expect(zonesOf(copy)).toHaveLength(zonesOf(play).length)
  expect(copy.rushers?.length).toBe(play.rushers?.length)
  const opponent = plays.find((other) => other.category !== play.category)!
  expect(matchUp(copy, opponent).play.players).toHaveLength(22)
})
