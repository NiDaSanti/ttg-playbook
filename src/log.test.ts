import { expect, test } from 'vitest'
import { MESSAGES } from './log'

test('there are 28 messages, numbered in order', () => {
  expect(Object.values(MESSAGES).map(([number]) => number)).toEqual(Array.from({ length: 28 }, (_, i) => i + 1))
})
