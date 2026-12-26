import { describe, expect, test } from 'vitest'
import { FIELD_WIDTH, VIEW_HEIGHT, screenToField, toSvg } from './coords'

describe('toSvg', () => {
  test('puts the deepest visible yard at the top', () => {
    expect(toSvg({ x: 8, y: 25 })).toEqual({ x: 8, y: 0 })
  })

  test('puts the backfield at the bottom', () => {
    expect(toSvg({ x: 8, y: -10 })).toEqual({ x: 8, y: VIEW_HEIGHT })
  })
})

describe('screenToField', () => {
  // A field drawn at 10 pixels per yard, offset on the page.
  const box = { left: 20, top: 100, width: FIELD_WIDTH * 10, height: VIEW_HEIGHT * 10 }

  test('reads the top left corner', () => {
    const point = screenToField(20, 100, box)
    expect(point.x).toBeCloseTo(0)
    expect(point.y).toBeCloseTo(25)
  })

  test('is the reverse of toSvg', () => {
    const start = { x: 14, y: 7 }
    const svg = toSvg(start)
    const point = screenToField(box.left + svg.x * 10, box.top + svg.y * 10, box)
    expect(point.x).toBeCloseTo(start.x)
    expect(point.y).toBeCloseTo(start.y)
  })
})
