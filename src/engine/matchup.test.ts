import { describe, expect, test } from 'vitest'
import { plays } from '../data/plays'
import { playSchema, type Play, type Player } from '../types/play'
import { describeOutcome, matchUp } from './matchup'
import { playDuration, positionAt } from './motion'

const offense = plays.filter((play) => play.category === 'offense')
const defense = plays.filter((play) => play.category === 'defense')
const find = (id: string) => plays.find((play) => play.id === id)!
const every = offense.flatMap((o) => defense.map((d) => ({ name: `${o.name} vs ${d.name}`, o, d })))
const defenders = (play: Play) => play.players.filter((player) => player.side === 'defense')

describe.each(every)('$name', ({ o, d }) => {
  const { play, ball, outcome } = matchUp(o, d)

  test('is a valid play with both teams, a ball and a result', () => {
    expect(playSchema.safeParse(play).error).toBeUndefined()
    expect(play.players).toHaveLength(22)
    expect(ball).toBeDefined()
    expect(outcome).toBeDefined()
  })

  test('nobody moves faster than a person can', () => {
    for (const { path } of defenders(play)) {
      for (let i = 1; i < path.length; i++) {
        const far = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y)
        expect(far / (path[i].time - path[i - 1].time)).toBeLessThan(8.5)
      }
    }
  })

  test('is the same from both pages', () => {
    const other = matchUp(d, o)
    expect(playDuration(other.play)).toBe(playDuration(play))
    expect(other.outcome?.type).toBe(outcome?.type)
  })
})

// The engine isn't told who should win these. It has to agree with the playbook.
test.each(offense)('$name works against the defense it beats', (play) => {
  const { outcome } = matchUp(play, find(play.beats!))
  if (play.kind === 'run') {
    expect(outcome).toMatchObject({ type: 'run' })
    expect(outcome?.type === 'run' && outcome.yards).toBeGreaterThanOrEqual(4)
  } else expect(outcome?.type).toBe('open')
})

test.each(defense)('$name stops the play it beats, as it was drawn', (play) => {
  expect(matchUp(find(play.beats!), play).outcome).toEqual({ type: 'stopped' })
  const { players } = matchUp(play, find(play.beats!)).play
  expect(players.filter(({ side }) => side === 'defense')).toEqual(defenders(play))
})

test('a man defender lines up over and follows whoever is there', () => {
  // Drawn against F in the backfield. Here it's H, out wide.
  const { play } = matchUp(find('slant'), find('corner-blitz'))
  const will = play.players.find(({ id }) => id === 'vs-will')!
  expect(Math.abs(will.start.x - 14)).toBeLessThan(2)
  expect(will.job).toBe('Man on H.')
})

test('the ball goes from the quarterback to the open receiver', () => {
  const { play, ball, outcome } = matchUp(find('slant'), find('cover-4'))
  if (outcome?.type !== 'open' || !ball) throw new Error('nobody was open')
  const near = (player: Player, time: number) => {
    const at = positionAt(player, time)
    const to = positionAt(ball, time)
    return Math.hypot(at.x - to.x, at.y - to.y)
  }
  expect(near(play.players.find(({ group }) => group === 'QB')!, 0)).toBeLessThan(1.5)
  expect(near(play.players.find(({ id }) => id === outcome.receiver.id)!, playDuration(play))).toBeLessThan(1.5)
})

describe("a coach's own plays", () => {
  const player = (id: string, side: 'offense' | 'defense', group: Player['group'], x: number, y: number, to?: [number, number]): Player => ({
    id, side, group, label: group[0], start: { x, y },
    path: to ? [{ x, y, time: 0 }, { x: to[0], y: to[1], time: 1.5 }] : [],
  })
  const own = (category: 'offense' | 'defense', players: Player[]): Play => ({
    id: `own-${category}`, version: 1, name: 'Mine', category, teamSize: 5, fieldWidth: 25, players,
  })
  const attack = own('offense', [
    player('p1', 'offense', 'QB', 12, -5),
    player('p2', 'offense', 'OL', 12, -1),
    player('p3', 'offense', 'WR', 3, -1, [3, 9]),
    player('p4', 'offense', 'WR', 21, -1, [14, 6]),
  ])
  const guard = own('defense', [player('p1', 'defense', 'DL', 12, 7, [12, -4]), player('p2', 'defense', 'DB', 4, 6)])

  test('work with shared ids, few players and a narrow field', () => {
    const { play, outcome } = matchUp(attack, guard)
    expect(playSchema.safeParse(play).success).toBe(true)
    expect(new Set(play.players.map(({ id }) => id)).size).toBe(6)
    expect(outcome?.type).toBe('open')
  })

  test('work with nobody to throw, and with nobody at all', () => {
    expect(matchUp(own('offense', [player('p1', 'offense', 'OL', 12, -1)]), guard).outcome).toBeUndefined()
    expect(matchUp(attack, own('defense', [player('p1', 'defense', 'DB', 4, 6)])).outcome?.type).toBe('open')
  })
})

test('results read well', () => {
  const [x] = find('slant').players.filter(({ id }) => id === 'x')
  const say = (outcome: Parameters<typeof describeOutcome>[0]) => describeOutcome(outcome, 'Slant', 'Cover 3')
  expect(say({ type: 'open', receiver: x, yards: 8, space: 1 })).toBe('X is open 8 yards deep, with 1 yard of room.')
  expect(say({ type: 'open', receiver: x, yards: -4, space: 9 })).toBe('X is open behind the line, with nobody within 5 yards, but it doesn’t go far.')
  expect(say({ type: 'run', carrier: x, yards: -1, tackled: true })).toBe('X is caught 1 yard behind the line.')
  expect(say({ type: 'stopped' })).toBe('Cover 3 is built to stop Slant.')
})
