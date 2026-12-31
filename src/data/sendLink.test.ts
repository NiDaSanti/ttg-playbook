import { deflateSync, strToU8 } from 'three/examples/jsm/libs/fflate.module.js'
import { expect, test } from 'vitest'
import { draftToPlay, newDraft, playToDraft } from '../engine/draft'
import { FORMATS } from '../engine/league'
import { matchUp, runSpecial } from '../engine/matchup'
import { questionsFor } from '../engine/quiz'
import { playsFor } from './book'
import { plays } from './plays'
import { openLink, packLink } from './sendLink'

const eleven = { playersPerSide: 11, format: 'college' }
const find = (id: string) => plays.find((play) => play.id === id)!

test('a built-in play comes out of its link the same, with its opponent, in every kind of football', () => {
  for (const { league } of FORMATS) {
    const all = playsFor(league.playersPerSide, [], league.format)
    const [offense, defense] = ['offense', 'defense'].map((side) => all.find(({ category }) => category === side)!)
    const code = packLink(offense, defense, [], league)
    expect(code).toMatch(/^[\w-]{20,200}$/)
    const sent = openLink(code)!
    expect(sent.play).toEqual(offense)
    expect(sent.opponent).toEqual(defense)
    expect(sent.league?.playersPerSide).toBe(league.playersPerSide)
  }
})

test('a coach’s own play goes along whole and runs the same, without the private parts', () => {
  const draft = { ...playToDraft(find('slant'), 'custom-1'), name: 'Friday’s “Slant” ⚡', description: 'Their corner is slow', notes: [{ id: 'n', x: 5, y: 5, text: 'Secret' }] }
  const vs = { ...playToDraft(find('cover-3'), 'custom-2'), name: 'Their base' }
  const [play, opponent] = [draftToPlay(draft), draftToPlay(vs)]
  const code = packLink(play, opponent, [draft, vs], eleven)
  expect(code.length).toBeLessThan(4000)
  const sent = openLink(code)!
  expect(sent.play.name).toBe(draft.name)
  expect(JSON.stringify(sent)).not.toMatch(/slow|Secret/)
  expect(matchUp(sent.play, sent.opponent!).outcome).toEqual(matchUp(play, opponent).outcome)
})

test('a drawing with both teams can play itself', () => {
  const draft = playToDraft(find('slant'), 'custom-1')
  const play = draftToPlay(draft)
  expect(openLink(packLink(play, { ...play, category: 'defense' }, [draft], eleven))?.opponent?.category).toBe('defense')
})

test('broken links are turned away, not crashed on', () => {
  const code = packLink(find('slant'), undefined, [], eleven)
  const empty = draftToPlay(newDraft('custom-1'))
  for (const bad of ['', 'hello', '%%%', code.slice(0, -8), 'A'.repeat(20000), packLink({ ...find('slant'), id: 'gone' }, undefined, [], eleven), packLink(empty, undefined, [newDraft('custom-1')], eleven)]) {
    expect(openLink(bad)).toBeUndefined()
  }
})

test('a small link that unpacks to something huge is turned away', () => {
  const pack = (text: string) => btoa(String.fromCharCode(...deflateSync(strToU8(text), { level: 9 }))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  const link = (changes: object) => pack(JSON.stringify({ v: 1, size: 11, play: { draft: { ...playToDraft(find('slant'), 'custom-1'), ...changes } } }))
  const { players } = playToDraft(find('slant'), 'custom-1')
  const drawn = (count: number) => players.map((player) => ({ ...player, points: Array.from({ length: count }, (_, i) => ({ x: i % 2, y: i % 3 })) }))
  // Made the same way as a good one, so it's the size that's refused.
  expect(openLink(link({}))).toBeDefined()
  expect(openLink(link({ players: drawn(20) }))).toBeDefined()
  for (const code of [link({ players: drawn(500) }), link({ players: drawn(100) }), link({ name: 'W'.repeat(3_000_000) }), link({ name: 'W'.repeat(101) }), pack(' '.repeat(10_000_000))]) {
    expect(code.length).toBeLessThan(16000)
    expect(openLink(code)).toBeUndefined()
  }
})

test('every question has one right answer among its choices, and makes sense', () => {
  let asked = 0
  for (const { league } of FORMATS) {
    for (const play of playsFor(league.playersPerSide, [], league.format)) {
      const side = play.category === 'defense' ? 'defense' : 'offense'
      for (const player of play.players.filter((other) => other.side === side)) {
        for (const { text, choices, answer, why } of questionsFor(player, play)) {
          asked++
          expect(choices.filter((choice) => choice === answer), `${play.name} ${player.label}: ${text}`).toHaveLength(1)
          expect(new Set(choices).size).toBe(choices.length)
          expect(choices.length).toBeGreaterThanOrEqual(2)
          expect(`${text}${choices.join()}${why}`).not.toMatch(/undefined|NaN/)
        }
      }
    }
  }
  expect(asked).toBeGreaterThan(3000)
})

test('the questions fit the job', () => {
  const ask = (id: string, player: string) => questionsFor(find(id).players.find((other) => other.id === player)!, find(id)).map(({ text, answer }) => `${text} ${answer}`)
  expect(ask('slant', 'x')).toEqual(['What route do you run? Slant'])
  expect(ask('slant', 'qb')).toEqual(['Who do you look at first? X', 'The rush is coming fast. Who gets the ball? X'])
})

test('a kicking play gets there with both teams, whether it came with the app or not', () => {
  const builtIn = playsFor(11, [], 'pro').find(({ name }) => name === 'Punt')!
  const league = { playersPerSide: 11, format: 'pro' }
  expect(openLink(packLink(builtIn, undefined, [], league))!.play).toEqual(builtIn)
  const draft = { ...playToDraft(builtIn, 'custom-1'), name: 'Our punt' }
  const sent = openLink(packLink(draftToPlay(draft), undefined, [draft], league))!.play
  expect(sent.kick).toEqual(draft.kick)
  expect(runSpecial(sent)?.outcome).toMatchObject({ type: 'kick', result: 'returned' })
})
