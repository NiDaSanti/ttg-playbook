import { expect, test } from 'vitest'
import { fileFor } from './pages'

const files = Object.keys(import.meta.glob('./**/*.tsx')).map((file) => file.replace('./', 'src/pages/'))

test.each(['/', '/plays', '/plays/new', '/plays/slant', '/plays/slant/edit', '/train', '/train/open', '/train/report', '/step', '/game-day', '/call-sheet', '/stats', '/settings', '/sign-in', '/account', '/nope'])(
  'the Developer look names a real file for %s',
  (address) => expect(files).toContain(fileFor(address)),
)

test('drawing a play and watching one are different files', () => {
  expect(fileFor('/plays/new')).toBe('src/pages/PlayEditor/PlayEditor.tsx')
  expect(fileFor('/plays/slant')).toBe('src/pages/PlayViewer/PlayPage.tsx')
})
