import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { View } from '../../engine/coords'
import { MAX_ZOOM, panView, zoomOf, zoomView } from '../../engine/zoom'

type Point = { x: number; y: number }

// How far one finger moves, in pixels, before it moves the field.
const PAN_START = 10

type ZoomOptions = {
  // One finger moves the field when it's zoomed in. Two fingers always do.
  panWithOne?: boolean
  // The touch became a zoom or a pan, so whatever it had started should be dropped.
  onTakeOver: () => void
}

// Pinch, trackpad and button zoom for a field. Put `area` on the element around it.
// Touches used here never reach the handlers inside or on that element.
export function useZoom(whole: View, { panWithOne = false, onTakeOver }: ZoomOptions) {
  const area = useRef<HTMLDivElement>(null)
  const [view, setView] = useState(whole)
  // Fingers move more often than React renders, so the latest view is kept here too.
  const latest = useRef(whole)
  // A different field, so any zoom on the last one means nothing.
  const [shown, setShown] = useState(whole)
  if (shown !== whole) {
    setShown(whole)
    setView(whole)
  }
  useLayoutEffect(() => {
    latest.current = whole
  }, [whole])
  const pointers = useRef(new Map<number, Point>())
  const takenOver = useRef(false)
  const start = useRef<Point>({ x: 0, y: 0 })

  function show(next: View) {
    latest.current = next
    setView(next)
  }

  // Pixels to a yard, and the middle of the element. The view is centered in it.
  function measure() {
    const { x, y, width, height } = area.current!.getBoundingClientRect()
    const { width: across, height: down } = latest.current
    return {
      scale: Math.min(width / across, height / down),
      middle: { x: x + width / 2, y: y + height / 2 },
    }
  }

  function zoomAt(factor: number, at: Point) {
    const { scale, middle } = measure()
    const { x, y, width, height } = latest.current
    show(
      zoomView(whole, latest.current, factor, {
        x: x + width / 2 + (at.x - middle.x) / scale,
        y: y + height / 2 + (at.y - middle.y) / scale,
      }),
    )
  }

  function panBy(dx: number, dy: number) {
    const { scale } = measure()
    show(panView(whole, latest.current, -dx / scale, -dy / scale))
  }

  function takeOver() {
    if (takenOver.current) return
    takenOver.current = true
    onTakeOver()
  }

  const onDown = useEffectEvent((event: PointerEvent) => {
    if ((event.target as Element).closest('button, label')) return
    // The first finger down starts over, in case an earlier one was never let go.
    if (event.isPrimary) {
      pointers.current.clear()
      takenOver.current = false
      start.current = { x: event.clientX, y: event.clientY }
    }
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size > 1) takeOver()
    if (takenOver.current) event.stopPropagation()
  })

  const onMove = useEffectEvent((event: PointerEvent) => {
    const from = pointers.current.get(event.pointerId)
    if (!from) return
    const to = { x: event.clientX, y: event.clientY }
    const [other] = [...pointers.current].filter(([id]) => id !== event.pointerId)
    if (other) {
      const still = other[1]
      const apart = (point: Point) => Math.hypot(point.x - still.x, point.y - still.y)
      const middle = { x: (to.x + still.x) / 2, y: (to.y + still.y) / 2 }
      panBy((to.x - from.x) / 2, (to.y - from.y) / 2)
      if (apart(from) > 0) zoomAt(apart(to) / apart(from), middle)
    } else if (panWithOne && !takenOver.current && zoomOf(whole, latest.current) > 1) {
      if (Math.hypot(to.x - start.current.x, to.y - start.current.y) < PAN_START) return
      takeOver()
      panBy(to.x - from.x, to.y - from.y)
    } else if (panWithOne && takenOver.current) {
      panBy(to.x - from.x, to.y - from.y)
    }
    pointers.current.set(event.pointerId, to)
    if (takenOver.current) event.stopPropagation()
  })

  const onUp = useEffectEvent((event: PointerEvent) => {
    pointers.current.delete(event.pointerId)
    if (takenOver.current) event.stopPropagation()
  })

  // Keeps the browser from scrolling the page during a pinch.
  const onTouch = useEffectEvent((event: TouchEvent) => {
    if (event.touches.length > 1 && event.cancelable) event.preventDefault()
  })

  // A trackpad pinch arrives as a wheel with Ctrl held. Zoomed in, two fingers pan.
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (event.ctrlKey) zoomAt(Math.exp(-event.deltaY / 100), { x: event.clientX, y: event.clientY })
    else if (zoomOf(whole, latest.current) > 1) panBy(-event.deltaX, -event.deltaY)
    else return
    event.preventDefault()
  })

  useEffect(() => {
    const element = area.current
    if (!element) return
    const listeners = new AbortController()
    const first = { capture: true, signal: listeners.signal }
    element.addEventListener('pointerdown', (event) => onDown(event), first)
    element.addEventListener('pointermove', (event) => onMove(event), first)
    element.addEventListener('pointerup', (event) => onUp(event), first)
    element.addEventListener('pointercancel', (event) => onUp(event), first)
    const active = { passive: false, signal: listeners.signal }
    element.addEventListener('touchstart', (event) => onTouch(event), active)
    element.addEventListener('touchmove', (event) => onTouch(event), active)
    element.addEventListener('wheel', (event) => onWheel(event), active)
    return () => listeners.abort()
  }, [])

  const zoom = zoomOf(whole, view)
  return {
    area,
    view,
    isZoomed: zoom > 1,
    canZoomIn: zoom < MAX_ZOOM,
    // For the buttons: around the middle of what's showing.
    zoomBy: (factor: number) => zoomAt(factor, measure().middle),
  }
}
