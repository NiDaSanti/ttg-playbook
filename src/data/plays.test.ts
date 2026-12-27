import { describe, expect, test } from 'vitest'
import { matchupsOf, plays } from './plays'

test('play ids are unique', () => {
  expect(new Set(plays.map((play) => play.id)).size).toBe(plays.length)
})

test.each(plays)('$name has a kind that fits its side', ({ category, kind }) => {
  const kinds = category === 'defense' ? ['blitz', 'front', 'coverage'] : ['run', 'play-action', 'pass']
  expect(kinds).toContain(kind)
})

test.each(plays)('$name has a description', ({ description }) => {
  expect(description).toBeTruthy()
})

describe('the playbook is even', () => {
  const count = (category: string) => plays.filter((play) => play.category === category).length

  test('both sides have the same number of plays', () => {
    expect(count('offense')).toBe(count('defense'))
  })

  test.each(plays)('$name beats one play and loses to a different one', (play) => {
    const { beats, losesTo } = matchupsOf(play)
    expect(beats?.category).not.toBe(play.category)
    expect(losesTo?.category).not.toBe(play.category)
    expect(beats).toBeDefined()
    expect(losesTo).toBeDefined()
    expect(beats).not.toBe(losesTo)
    expect(plays.filter((other) => other.beats === play.id)).toHaveLength(1)
  })
})

test.each(plays.filter((play) => play.category === 'defense'))(
  '$name has an offense to defend',
  (play) => {
    expect(play.players.filter((player) => player.side === 'offense')).toHaveLength(11)
  },
)

test.each(plays)('$name has 11 players on its side', (play) => {
  const side = play.category === 'defense' ? 'defense' : 'offense'
  expect(play.players.filter((player) => player.side === side)).toHaveLength(11)
})
