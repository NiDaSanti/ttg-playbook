import { expect, test } from 'vitest'
import { MESSAGES } from './log'

test('there are 26 messages, numbered in order', () => {
  expect(Object.values(MESSAGES).map(([number]) => number)).toEqual(Array.from({ length: 26 }, (_, i) => i + 1))
})
