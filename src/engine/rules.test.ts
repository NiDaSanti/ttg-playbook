import { expect, test } from 'vitest'
import { playsFor } from '../data/book'
import { FORMATIONS, formationsFor, lineUpIn } from '../data/formations'
import { isFlag } from '../data/starters'
import type { Draft, DraftPlayer } from '../types/draft'
import { conceptsFor, runConcept } from './concepts'
import { newDraft, playToDraft, setMotion } from './draft'
import { FORMATS } from './league'
import { allowKey, canBlitz, canCall, problemsIn, startLegal } from './rules'
import { findIdeas } from './judge'
import { pressuresFor, runPressure } from './coverages'

const leagueOf = (id: string) => FORMATS.find((format) => format.id === id)!.league
const lined = (format: string, formation: string, change: (player: DraftPlayer) => Partial<DraftPlayer> = () => ({})): Draft => {
  const draft = newDraft('a', leagueOf(format), FORMATIONS.find(({ name }) => name === formation)!.side)
  const found = formationsFor(draft.category === 'defense' ? 'defense' : 'offense', draft).find(({ name }) => name === formation)!
  return { ...draft, players: lineUpIn([], found, draft.fieldWidth).map((player) => ({ ...player, ...change(player) })) }
}
const rulesIn = (draft: Draft, allows?: string[]) => problemsIn(draft, allows).map(({ rule }) => rule)
const go = ({ start }: DraftPlayer) => ({ points: [{ x: start.x, y: 10 }], pathType: 'route' as const })

test.each(FORMATS)('every built-in play is legal in $name', ({ id, league }) => {
  const wrong = playsFor(league.playersPerSide, [], id)
    .map((play) => ({ name: play.name, rules: rulesIn({ ...playToDraft(play, 'a'), format: id }) }))
    // It's in the 11-player book for everyone, and says that most high schools don't allow it.
    .filter(({ name, rules }) => rules.length > 0 && !(id === 'school' && name === 'Tush Push'))
  expect(wrong).toEqual([])
})

test.each(FORMATS)('one-tap plays and motion are legal from every formation in $name', ({ id, league }) => {
  const draft = newDraft('a', league)
  for (const formation of formationsFor('offense', draft)) {
    const players = lineUpIn([], formation, league.fieldWidth)
    for (const concept of conceptsFor(players)) {
      if (!canCall({ ...draft, players }, concept)) continue
      const drawn = runConcept(players, concept, league.fieldWidth, isFlag(id))
      expect([formation.name, concept.name, ...rulesIn({ ...draft, players: drawn }).filter((rule) => rule !== 'push')]).toEqual([formation.name, concept.name])
    }
    for (const player of players.filter(({ group }) => group === 'WR')) {
      const moved = setMotion(player, 'across', players, league.fieldWidth)
      const rules = rulesIn({ ...draft, players: players.map((other) => (other === player ? moved : other)) })
      expect([formation.name, player.label, rules.filter((rule) => rule.includes('motion'))]).toEqual([formation.name, player.label, []])
    }
  }
})

test('a tight end covered by a receiver can’t go out, and one tap fixes it', () => {
  const draft = lined('school', 'Trips', (player) => (player.label === 'Z' ? { ...go(player), start: { ...player.start, y: -1 } } : player.label === 'Y' ? go(player) : {}))
  const [problem] = problemsIn(draft)
  expect(problem).toMatchObject({ rule: 'covered', text: 'Y can’t go out for a pass.', fix: { label: 'Move Z back' } })
  expect(problemsIn({ ...draft, players: problem.fix!.players })).toEqual([])
  // Staying in to block is fine, and in six-player everyone can catch.
  expect(rulesIn({ ...draft, players: draft.players.map((player) => (player.label === 'Y' ? { ...player, points: [], pathType: 'block' } : player)) })).toEqual([])
})

test('high school and college count who’s behind the line, and the pros count who’s on it', () => {
  const back = (player: DraftPlayer) => (player.label === 'X' ? { start: { ...player.start, y: -3 } } : {})
  expect([rulesIn(lined('school', 'Trips', back)), rulesIn(lined('college', 'Trips', back)), rulesIn(lined('pro', 'Trips', back))]).toEqual([['backs'], ['backs'], ['line']])
  // Half a team isn't wrong yet.
  const half = lined('pro', 'Trips', back)
  expect(rulesIn({ ...half, players: half.players.slice(0, 6) })).toEqual([])
})

test('how far a lineman can go on a pass depends on the level', () => {
  const at = (y: number) => (player: DraftPlayer) => (player.label === 'X' ? go(player) : player.label === 'C' ? { points: [{ x: player.start.x, y }], pathType: 'block' as const } : {})
  const far = (y: number) => ['pro', 'school', 'college'].map((id) => rulesIn(lined(id, 'Trips', at(y))).includes('lineman'))
  expect([far(1), far(2), far(3), far(4)]).toEqual([[false, false, false], [true, false, false], [true, true, false], [true, true, true]])
})

test('only one player moves at the snap, sideways, from behind the line', () => {
  const moving = (labels: string[], from: number) => (player: DraftPlayer) => (labels.includes(player.label) ? { motion: { x: player.start.x + 6, y: from, fast: false } } : {})
  expect(rulesIn(lined('school', 'Trips', moving(['H'], -2)))).toEqual([])
  expect(rulesIn(lined('school', 'Trips', moving(['H', 'Z'], -2)))).toEqual(['two-motion'])
  expect(rulesIn(lined('school', 'Trips', moving(['X'], -1)))).toEqual(['line-motion'])
  expect(rulesIn(lined('school', 'Trips', moving(['H'], -6)))).toEqual(['forward-motion'])
  expect(rulesIn(lined('arena', 'Trips', moving(['H'], -6)))).toEqual([])
})

test('pushing the runner is a foul in high school, and fine in college and the pros', () => {
  const push = (player: DraftPlayer) => (player.group === 'RB' ? { pushes: true } : {})
  expect(['school', 'college', 'pro'].map((id) => rulesIn(lined(id, 'Tush Push', push)))).toEqual([['push'], [], []])
})

test('flag rushers start 7 yards back, nobody blocks, and the quarterback can’t keep it', () => {
  const rush = (player: DraftPlayer) => (player.group === 'DL' ? { start: { ...player.start, y: 4 } } : {})
  const defense = lined('flag-7', 'Cover 3', rush)
  const [problem] = problemsIn(defense)
  expect(problem.rule).toBe('rush')
  expect(problemsIn({ ...defense, players: problem.fix!.players })).toEqual([])
  expect(rulesIn(lined('flag-7', 'Spread', (player) => (player.group === 'QB' ? { ...go(player), carries: true } : player.label === 'X' ? { ...go(player), pathType: 'block' as const } : {})))).toEqual(['keep', 'block'])
})

test('nobody lines up past the ball', () => {
  const [problem] = problemsIn(lined('school', 'Trips', (player) => (player.label === 'X' ? { start: { ...player.start, y: 1 } } : {})))
  expect(problem).toMatchObject({ rule: 'offside', text: 'X is offside.' })
})

test('a rule a league does its own way is left alone, for that kind of football only', () => {
  const push = (player: DraftPlayer) => (player.group === 'RB' ? { pushes: true } : {})
  const draft = lined('school', 'Tush Push', push)
  expect(allowKey(draft, 'push')).toBe('school:push')
  expect(rulesIn(draft, ['school:push'])).toEqual([])
  expect(rulesIn(draft, ['nine:push'])).toEqual(['push'])
})

test.each(FORMATS)('one-tap blitzes are legal from every defense in $name', ({ league }) => {
  const draft: Draft = { ...newDraft('a', league), category: 'defense' }
  if (!canBlitz(draft)) return
  for (const formation of formationsFor('defense', draft)) {
    const players = lineUpIn([], formation, league.fieldWidth)
    for (const call of pressuresFor(players, league.fieldWidth)) {
      const sent = startLegal(draft, runPressure(players, call, league.fieldWidth))
      expect([formation.name, call.name, ...rulesIn({ ...draft, players: sent })]).toEqual([formation.name, call.name])
    }
  }
})

test('ideas for a better play don’t break a rule', () => {
  // Z covers Y, so a route for Y would help and wouldn't count.
  const draft = lined('school', 'Trips', (player) =>
    player.label === 'Z' ? { start: { ...player.start, y: -1 } } : player.label === 'X' ? { points: [{ x: player.start.x, y: 3 }], pathType: 'route' } : player.label === 'Y' ? { pathType: 'block' } : {})
  expect(problemsIn(draft)).toEqual([])
  const ideas = findIdeas(draft)
  expect(ideas.length).toBeGreaterThan(0)
  expect(ideas.flatMap(({ players }) => rulesIn({ ...draft, players }))).toEqual([])
})
