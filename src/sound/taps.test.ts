import { expect, test } from 'vitest'
import { soundOf } from './taps'

const inside = (...found: string[]) => ({ closest: (selector: string) => found.includes(selector) || null })

test('buttons sound like a catch, pages like pads, starting a play like a whistle, and the rest is quiet', () => {
  expect(soundOf(inside('a[href]'))).toBe('pads')
  expect(soundOf(inside('button:not(:disabled)'))).toBe('catch')
  expect(soundOf(inside('[data-sound=whistle]:not(:disabled)', 'button:not(:disabled)'))).toBe('whistle')
  expect(soundOf(inside('[data-sound=none]', 'button:not(:disabled)'))).toBeUndefined()
  expect(soundOf(inside())).toBeUndefined()
})
