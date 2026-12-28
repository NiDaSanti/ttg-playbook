import { describe, expect, test } from 'vitest'
import { formationsFor, lineUpIn } from '../data/formations'
import { draftSchema, type DraftPlayer } from '../types/draft'
import { playSchema, type DrawnPoint, type Position } from '../types/play'
import { inOrder, needsJob, shortJob } from './assignments'
import { bendOf, curvedPath, fitStroke, setBend, setRound, straighten } from './curve'
import { bendLeg, createPlayer, crossOver, draftToPlay, findTarget, flipPlayers, mirrorMate, mirrorTo, movePlayer, movePoint, newDraft, playToDraft } from './draft'
import { jobOf } from './jobs'
import { positionAt } from './motion'
import { routeName } from './routeName'
import { treesFor } from './routes'

const start = { x: 8, y: -1 }
const post: DrawnPoint[] = [{ x: 8, y: 10 }, { x: 14, y: 20 }]
const gap = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y)
const nearest = (path: Position[], at: Position) => Math.min(...path.map((point) => gap(point, at)))
const receiver: DraftPlayer = { ...createPlayer([], 'WR', start), points: post }
const playOf = (players: DraftPlayer[]) => draftToPlay({ ...newDraft('custom-1'), players })

describe('a curved path', () => {
  test('without curves it is just the points', () => {
    expect(curvedPath(start, post)).toEqual([start, ...post])
  })

  test('goes through the bend and still ends where it should', () => {
    const points = setBend(start, post, 0, { x: 4, y: 5 })
    const path = curvedPath(start, points)
    expect(nearest(path, { x: 4, y: 5 })).toBeLessThan(0.5)
    expect(path[0]).toEqual(start)
    expect(path.at(-1)).toEqual({ x: 14, y: 20 })
    expect(nearest(path, { x: 8, y: 10 })).toBe(0)
  })

  test('a rounded cut misses the corner, with no sharp turns', () => {
    const square = [{ x: 8, y: 10 }, { x: 18, y: 10 }]
    const path = curvedPath(start, setRound(square, true))
    expect(nearest(path, square[0])).toBeGreaterThan(0.5)
    expect(path.at(-1)).toEqual(square[1])
    for (let i = 2; i < path.length; i++) {
      const [a, b] = [Math.atan2(path[i - 1].y - path[i - 2].y, path[i - 1].x - path[i - 2].x), Math.atan2(path[i].y - path[i - 1].y, path[i].x - path[i - 1].x)]
      expect(Math.abs(a - b)).toBeLessThan(0.6)
    }
  })

  test('a bend put back in line is straight, and Straighten clears them all', () => {
    const points = setBend(start, post, 0, { x: 4, y: 5 })
    expect(setBend(start, points, 0, bendOf(start, post, 0))[0].bend).toBeUndefined()
    expect(curvedPath(start, straighten(points))).toEqual([start, ...post])
  })

  test('stays on the field', () => {
    const path = curvedPath({ x: 1, y: -1 }, [{ x: 1, y: 20, bend: { x: 0, y: 10 } }, { x: 1, y: 39, bend: { x: 0, y: 30 } }])
    for (const { x } of path) expect(x).toBeGreaterThanOrEqual(0)
  })
})

describe('tracing with a finger', () => {
  const wiggle = (path: Position[]) => path.map(({ x, y }, i) => ({ x: x + (i % 2 ? 0.12 : -0.12), y }))
  const dense = (points: DrawnPoint[]) =>
    curvedPath(start, points).flatMap((to, i, all) => {
      const from = all[i - 1] ?? to
      const count = Math.max(1, Math.ceil(gap(from, to) / 0.4))
      return Array.from({ length: count }, (_, k) => ({ x: from.x + ((to.x - from.x) * (k + 1)) / count, y: from.y + ((to.y - from.y) * (k + 1)) / count }))
    })

  test.each<[string, DrawnPoint[], number]>([
    ['a straight line', [{ x: 8, y: 20 }], 1],
    ['a sharp post', post, 3],
    ['one long curve', [{ x: 20, y: 18, bend: { x: 9, y: 12 } }], 3],
    ['a wheel', [{ x: 3, y: 5, bend: { x: 5, y: 0 } }, { x: 3, y: 22 }], 4],
  ])('%s becomes a few points that follow it', (_, points, most) => {
    const stroke = wiggle(dense(points))
    const drawn = fitStroke(stroke)
    expect(drawn.length).toBeLessThanOrEqual(most)
    const path = dense(drawn)
    for (const at of stroke) expect(nearest(path, at)).toBeLessThan(1.3)
  })

  test('a tiny slip draws nothing', () => {
    expect(fitStroke([start, { x: 8.3, y: -0.8 }])).toEqual([])
  })
})

describe('curved routes in a play', () => {
  const curved = bendLeg({ ...receiver, points: setRound(post, true) }, 1, { x: 9, y: 16 })

  test('make a valid play that runs along the curve at the same speed', () => {
    const play = playOf([curved])
    expect(playSchema.safeParse(play).error).toBeUndefined()
    const [{ path }] = play.players
    for (let i = 1; i < path.length; i++) expect(gap(path[i], path[i - 1]) / (path[i].time - path[i - 1].time)).toBeCloseTo(6, -0.5)
    const end = positionAt(play.players[0], 99)
    expect(end).toEqual({ x: 14, y: 20 })
  })

  test('saving and copying keep the curve and its few points', () => {
    const draft = { ...newDraft('custom-1'), name: 'Curvy', players: [curved] }
    expect(draftSchema.parse(JSON.parse(JSON.stringify(draft))).players[0].points[1].bend).toEqual({ x: 9, y: 16 })
    const [copy] = playToDraft(draftToPlay(draft), 'copy').players
    expect(copy.points).toEqual(curved.points)
  })

  test('every preset keeps its name with rounded cuts', () => {
    for (const group of ['WR', 'TE'] as const) {
      const player = createPlayer([], group, start)
      for (const { name, points, pathType } of treesFor(player).find(({ title }) => title === 'Routes')!.presets) {
        const named = (drawn: DrawnPoint[]) => routeName(playOf([{ ...player, points: drawn, pathType }]).players[0])
        expect(named(setRound(points, true)), name).toBe(named(points))
      }
    }
  })

  test('one long curve gets a name and a sentence', () => {
    const play = playOf([{ ...receiver, points: [{ x: 18, y: 20, bend: { x: 9, y: 12 } }] }])
    expect(routeName(play.players[0])).toBe('Post')
    expect(jobOf(play.players[0], play)).toMatch(/^Post route\. Run up to 12 yards, then/)
  })

  test('moving, crossing and flipping carry the bends', () => {
    expect(movePlayer(curved, { x: 10, y: -1 }).points[1].bend).toEqual({ x: 11, y: 16 })
    expect(crossOver(curved, { x: 45, y: -1 }).points[1].bend).toEqual({ x: 44, y: 16 })
    expect(flipPlayers([curved])[0].points[1]).toMatchObject({ x: 39.3, y: 20, bend: { x: 44.3, y: 16 }, round: true })
    expect(movePoint(curved, 1, { x: 16, y: 22 }).points[1]).toMatchObject({ x: 16, y: 22, bend: { x: 10, y: 17 } })
  })

  test('the middle of a stretch can be grabbed, but its points win', () => {
    expect(findTarget([receiver], receiver.id, { x: 8, y: 4.5 }, 1)?.part).toEqual({ leg: 0 })
    expect(findTarget([receiver], receiver.id, { x: 8, y: 9.6 }, 6)?.part).toBe(0)
    expect(findTarget([receiver], null, { x: 8, y: 4.5 }, 1)).toBeNull()
  })
})

describe('assigning', () => {
  const eleven = { teamSize: 11 }
  const lined = lineUpIn([], formationsFor('offense', eleven).find(({ name }) => name === 'Shotgun')!)

  test('says who still needs a job, and what the rest do', () => {
    const waiting = lined.filter(needsJob)
    expect(waiting.length).toBeGreaterThan(0)
    expect(waiting.every(({ group }) => ['WR', 'TE', 'RB'].includes(group))).toBe(true)
    const x = lined.find(({ label }) => label === 'X')!
    const play = playOf(lined.map((player) => (player === x ? { ...player, points: [{ x: x.start.x, y: 10 }, { x: x.start.x + 6, y: 20 }] } : player)))
    expect(shortJob(play.players.find(({ id }) => id === x.id)!, play)).toBe('Post')
    expect(inOrder(lined)[0].group).toBe('QB')
    for (const formation of formationsFor('defense', eleven)) expect(lineUpIn([], formation).filter(needsJob), formation.name).toEqual([])
  })

  test('a mirrored route goes to the other side, turned around', () => {
    const x: DraftPlayer = { ...lined.find(({ label }) => label === 'X')!, points: [{ x: 8, y: 10 }, { x: 14, y: 20, bend: { x: 9, y: 16 } }] }
    const mate = mirrorMate(lined, x)!
    expect(mate.start.x).toBeGreaterThan(26.65)
    const turned = mirrorTo(x, mate)
    const name = (player: DraftPlayer) => routeName(playOf([player]).players[0])
    expect(name(turned)).toBe(name(x))
    expect(turned.id).toBe(mate.id)
    expect(turned.points[1].bend).toBeDefined()
  })
})
