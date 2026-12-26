import { expect, test } from 'vitest'
import { plays } from './plays'

test('play ids are unique', () => {
  expect(new Set(plays.map((play) => play.id)).size).toBe(plays.length)
})

test.each(plays)('$name has 11 players on its side', (play) => {
  const side = play.category === 'defense' ? 'defense' : 'offense'
  expect(play.players.filter((player) => player.side === side)).toHaveLength(11)
})
