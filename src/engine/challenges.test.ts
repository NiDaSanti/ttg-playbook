import { expect, test } from 'vitest'
import { formationsFor, lineUpIn } from '../data/formations'
import { isFlag } from '../data/starters'
import type { Draft } from '../types/draft'
import { CHALLENGES, nextUp, standingsFor } from './challenges'
import { conceptsFor, runConcept } from './concepts'
import { newDraft } from './draft'
import { canJudge, findIdeas, judge, type Score } from './judge'
import { FORMATS } from './league'

const draftFor = (id: string, concept?: string): Draft => {
  const { league } = FORMATS.find((format) => format.id === id)!
  const blank = { ...newDraft('custom-1', league, 'offense'), format: id }
  const players = lineUpIn([], formationsFor('offense', blank)[0], league.fieldWidth)
  const called = conceptsFor(players).find(({ name }) => name === concept)
  return { ...blank, players: called ? runConcept(players, called, league.fieldWidth, isFlag(id)) : players }
}
const score = (change: Partial<Score> = {}): Score => ({ id: 'a', name: 'A', isWin: true, result: 'open', yards: 5, traits: ['zone'], ...change })

test('nothing is scored until someone has something to do', () => {
  const draft = draftFor('six')
  const idle = { ...draft, players: draft.players.map((player) => ({ ...player, points: [], carries: false, job: undefined })) }
  expect(canJudge(idle)).toBe(false)
  expect(judge(idle)).toEqual([])
})

test('an idea really does beat more than the play it came from', () => {
  const draft = draftFor('flag-5', 'Slants')
  const wins = judge(draft).filter(({ isWin }) => isWin).length
  const ideas = findIdeas(draft)
  expect(ideas.length).toBeGreaterThan(0)
  for (const idea of ideas) {
    expect(idea.wins).toBeGreaterThan(wins)
    expect(judge({ ...draft, players: idea.players }).filter(({ isWin }) => isWin)).toHaveLength(idea.wins)
  }
})

test('a challenge counts only its own kind of defense, and is met when they’re all beaten', () => {
  const zone = (scores: Score[]) => standingsFor(scores, draftFor('six')).find(({ id }) => id === 'zone')
  expect(zone([score(), score({ isWin: false }), score({ traits: ['man'], isWin: false })])).toMatchObject({ have: 1, need: 2, isMet: false })
  expect(zone([score(), score(), score({ traits: ['man'], isWin: false })])).toMatchObject({ have: 2, need: 2, isMet: true })
  // Only one of them isn't a challenge.
  expect(zone([score()])).toBeUndefined()
})

test('the next challenge is the closest one not won yet', () => {
  const standings = standingsFor([score(), score(), score({ traits: ['man'], isWin: false }), score({ traits: ['man'] })], draftFor('six'))
  const met = new Set(standings.filter(({ isMet }) => isMet).map(({ id }) => id))
  expect(met.has('zone')).toBe(true)
  const next = nextUp(standings, met)!
  expect(met.has(next.id)).toBe(false)
})

test('every challenge has its own id', () => {
  expect(new Set(CHALLENGES.map(({ id }) => id)).size).toBe(CHALLENGES.length)
})
