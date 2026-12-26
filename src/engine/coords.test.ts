import { describe, expect, test } from 'vitest'
import { screenToField, standardView, toSvg, viewAround } from './coords'

describe('toSvg', () => {
  test('puts the deepest visible yard at the top', () => {
    expect(toSvg({ x: 8, y: 25 })).toEqual({ x: 8, y: 0 })
  })

  test('puts the backfield at the bottom', () => {
    expect(toSvg({ x: 8, y: -10 })).toEqual({ x: 8, y: 35 })
  })
})

describe('viewAround', () => {
  test('fits every position with room to spare', () => {
    const view = viewAround([
      { x: 5, y: -8 },
      { x: 47, y: 20 },
    ])
    expect(view).toEqual({ x: 2.5, y: 2.5, width: 47, height: 33 })
  })

  test('does not zoom in too far on one player, and keeps the player centered', () => {
    const view = viewAround([{ x: 20, y: 0 }])
    expect(view.width).toBeGreaterThanOrEqual(36)
    expect(view.x + view.width / 2).toBe(20)
  })
})

describe('standardView', () => {
  test('shows the full width, 25 yards ahead and 10 behind', () => {
    expect(standardView([{ x: 8, y: 0 }])).toEqual({ x: 0, y: 0, width: 53.3, height: 35 })
  })

  test('stretches for a deep route', () => {
    expect(standardView([{ x: 8, y: 37.5 }])).toEqual({ x: 0, y: -15, width: 53.3, height: 50 })
  })
})

test('screenToField is the reverse of drawing at a scale and offset', () => {
  const matrix = { a: 10, d: 10, e: 20, f: 100 }
  const start = { x: 14, y: 7 }
  const svg = toSvg(start)
  expect(screenToField(20 + svg.x * 10, 100 + svg.y * 10, matrix)).toEqual(start)
})
