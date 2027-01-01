import { expect, test } from 'vitest'
import { MESSAGES } from './log'

test('there are 30 messages, numbered in order', () => {
  expect(Object.values(MESSAGES).map(([number]) => number)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1))
})
