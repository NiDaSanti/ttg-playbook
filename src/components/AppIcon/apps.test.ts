import { expect, test } from 'vitest'
import { appAt } from './apps'

test('the taskbar lights up the part of the app a page belongs to', () => {
  expect(appAt('/')?.name).toBe('Dashboard')
  expect(appAt('/plays')?.name).toBe('Playbook')
  expect(appAt('/plays/slant')?.name).toBe('Playbook')
  expect(appAt('/plays/new')?.name).toBe('Create')
  expect(appAt('/plays/custom-1/edit')?.name).toBe('Create')
  expect(appAt('/train/run-pass')?.name).toBe('Practice')
  expect(appAt('/call-sheet')?.name).toBe('Game Day')
  expect(appAt('/stats')?.name).toBe('Game Day')
  expect(appAt('/settings')?.name).toBe('Settings')
  expect(appAt('/account')?.name).toBe('Settings')
  expect(appAt('/nowhere')).toBeUndefined()
})
