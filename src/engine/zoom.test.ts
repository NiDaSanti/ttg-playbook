import { expect, test } from 'vitest'
import { MAX_ZOOM, panView, zoomOf, zoomView } from './zoom'

const whole = { x: 0, y: 0, width: 50, height: 35 }

test('the point between the fingers stays put', () => {
  const around = { x: 20, y: 10 }
  const view = zoomView(whole, whole, 2, around)
  expect(view).toEqual({ x: 10, y: 5, width: 25, height: 17.5 })
  expect((around.x - view.x) / view.width).toBe(around.x / whole.width)
})

test('zoom stops at the whole field and at the closest look', () => {
  const close = zoomView(whole, whole, 100, { x: 25, y: 10 })
  expect(zoomOf(whole, close)).toBe(MAX_ZOOM)
  expect(zoomView(whole, close, 0.001, { x: 40, y: 30 })).toEqual(whole)
})

test('panning stops at the edges', () => {
  const view = zoomView(whole, whole, 2, { x: 25, y: 17.5 })
  expect(panView(whole, view, -100, 100)).toEqual({ x: 0, y: 17.5, width: 25, height: 17.5 })
  expect(panView(whole, whole, 5, 5)).toEqual(whole)
})
