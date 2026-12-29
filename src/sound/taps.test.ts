import { expect, test } from 'vitest'
import { soundOf } from './taps'

const inside = (...found: string[]) => ({ closest: (selector: string) => found.includes(selector) || null })

test('going to a page clicks, pressing a button ticks, and the rest is quiet', () => {
  expect(soundOf(inside('a[href]'))).toBe('click')
  expect(soundOf(inside('button:not(:disabled)'))).toBe('tick')
  expect(soundOf(inside())).toBeUndefined()
})
