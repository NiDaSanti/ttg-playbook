import { expect, test } from 'vitest'
import { appAt } from './apps'

test('the taskbar lights up the part of the app a page belongs to', () => {
  expect(appAt('/')?.name).toBe('Dashboard')
  expect(appAt('/plays')?.name).toBe('Playbook')
  expect(appAt('/plays/slant')?.name).toBe('Playbook')
  expect(appAt('/plays/new')?.name).toBe('Play Creator')
  expect(appAt('/plays/custom-1/edit')?.name).toBe('Play Creator')
  expect(appAt('/train/run-pass')?.name).toBe('Practice')
  expect(appAt('/nowhere')).toBeUndefined()
})
