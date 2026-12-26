import { expect, test } from 'vitest'
import { plays } from './plays'

test('play ids are unique', () => {
  expect(new Set(plays.map((play) => play.id)).size).toBe(plays.length)
})

test.each(plays)('$name has a description', ({ description }) => {
  expect(description).toBeTruthy()
})

test('beats points to a real play', () => {
  const ids = plays.map((play) => play.id)
  for (const { beats } of plays) if (beats) expect(ids).toContain(beats)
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
