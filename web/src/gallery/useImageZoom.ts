import { useCallback, useLayoutEffect, useRef, useState } from 'react'

export type Size = { width: number; height: number }
type Point = { x: number; y: number }
export type Zoom = Point & { scale: number }

const fit: Zoom = { scale: 1, x: 0, y: 0 }
const center: Point = { x: 0, y: 0 }
const tapSlop = 7
const limit = (scale: number) => Math.min(5, Math.max(1, scale))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export function boardTilt(dx: number, dy: number, { width, height }: Size) {
  const side = Math.max(180, Math.min(width, height))
  const yaw = 48 * Math.tanh(2.3 * dx / side)
  const pitch = -32 * Math.tanh(2.7 * dy / side)
  // For rotateY followed by rotateX, keep the closest corner at the original
  // depth. The near edge stays inside the reader as the far edge recedes.
  const y = yaw * Math.PI / 180, x = pitch * Math.PI / 180
  const retreat = (width * Math.abs(Math.sin(y)) + height * Math.abs(Math.sin(x) * Math.cos(y))) / 2
  return { yaw, pitch, retreat }
}

export function clampZoom(view: Zoom, image: Size, viewport: Size): Zoom {
  const scale = limit(view.scale)
  if (scale === 1) return fit
  function offset(value: number, extent: number) {
    return extent <= 0 ? 0 : Math.max(-extent, Math.min(value, extent))
  }
  return {
    scale,
    x: offset(view.x, (image.width * scale - viewport.width) / 2),
    y: offset(view.y, (image.height * scale - viewport.height) / 2),
  }
}

// A pinch changes the focal point as well as the scale. Clamp only the final transform.
function reframe(view: Zoom, scale: number, from: Point, to: Point, image: Size, viewport: Size) {
  const ratio = limit(scale) / view.scale
  return clampZoom({
    scale,
    x: to.x + (view.x - from.x) * ratio,
    y: to.y + (view.y - from.y) * ratio,
  }, image, viewport)
}

export function zoomAt(view: Zoom, scale: number, point: Point, image: Size, viewport: Size): Zoom {
  return reframe(view, scale, point, point, image, viewport)
}

export function useImageZoom(image: Size, viewport: Size, enabled: boolean) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState(fit)
  const [tilt, setTilt] = useState<ReturnType<typeof boardTilt> | null>(null)
  const turnStart = useRef<Point | null>(null)
  const atFit = useRef(true)
  useLayoutEffect(() => { atFit.current = view.scale === 1 }, [view.scale])
  const straighten = useCallback(() => {
    turnStart.current = null
    setTilt(null)
  }, [])
  const reset = useCallback(() => { straighten(); setView(fit) }, [straighten])
  const zoomTo = useCallback((scale: number) => {
    if (!enabled) return
    straighten()
    setView(v => zoomAt(v, scale, center, image, viewport))
  }, [enabled, image.width, image.height, viewport.width, viewport.height, straighten])
  const panBy = useCallback((x: number, y: number) => {
    if (enabled) setView(v => clampZoom({ scale: v.scale, x: v.x + x, y: v.y + y }, image, viewport))
  }, [enabled, image.width, image.height, viewport.width, viewport.height])

  useLayoutEffect(() => {
    reset()
    const stage = stageRef.current
    if (!enabled || !stage || !image.width || !image.height || !viewport.width || !viewport.height) return
    const pointers = new Map<number, Point>()
    type Tap = { point: Point; time: number; kind: string }
    let start: Tap | undefined
    let lastTap: Tap | undefined

    const local = (e: MouseEvent) => {
      const rect = stage.getBoundingClientRect()
      return { x: e.clientX - rect.left - rect.width / 2, y: e.clientY - rect.top - rect.height / 2 }
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (pointers.size > 1) return
      straighten()
      start = lastTap = undefined
      const point = local(e)
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.height : 1
      const factor = Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.002))
      setView(v => zoomAt(v, v.scale * factor, point, image, viewport))
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || pointers.size >= 2) return
      e.preventDefault()
      e.stopPropagation()
      const point = local(e)
      stage.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, point)
      if (pointers.size === 1) {
        start = { point, time: e.timeStamp, kind: e.pointerType }
        turnStart.current = atFit.current ? point : null
      } else {
        // A pinch owns the whole gesture, even after one finger is lifted.
        straighten()
        start = lastTap = undefined
      }
    }
    const move = (e: PointerEvent) => {
      const before = pointers.get(e.pointerId)
      if (!before) return
      e.stopPropagation()
      const point = local(e)
      pointers.set(e.pointerId, point)
      if (start && distance(start.point, point) > tapSlop) start = lastTap = undefined
      if (pointers.size === 1) {
        const origin = turnStart.current
        if (!origin) panBy(point.x - before.x, point.y - before.y)
        else if (!start) {
          const travel = 1 - tapSlop / Math.max(tapSlop, distance(origin, point))
          setTilt(boardTilt((point.x - origin.x) * travel, (point.y - origin.y) * travel, image))
        }
        return
      }
      const other = [...pointers.values()].find(p => p !== point)!
      const factor = distance(point, other) / Math.max(1, distance(before, other))
      const from = midpoint(before, other)
      const to = midpoint(point, other)
      setView(v => reframe(v, v.scale * factor, from, to, image, viewport))
    }
    const release = (id: number) => {
      pointers.delete(id)
      if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id)
    }
    const end = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return
      e.stopPropagation()
      straighten()
      release(e.pointerId)
      const point = local(e)
      // Recognize double taps and mouse double clicks once, using pointer events only.
      if (e.type === 'pointerup' && start && e.timeStamp - start.time < 350 && distance(start.point, point) <= tapSlop) {
        if (lastTap && lastTap.kind === start.kind && e.timeStamp - lastTap.time < 350 &&
            distance(lastTap.point, point) < 24) {
          setView(v => v.scale > 1 ? fit : zoomAt(v, 2.5, point, image, viewport))
          lastTap = undefined
        } else lastTap = { point, time: e.timeStamp, kind: start.kind }
      } else lastTap = undefined
      start = undefined
    }
    const cancel = () => {
      straighten()
      start = lastTap = undefined
      for (const id of pointers.keys()) release(id)
    }
    const events = new AbortController()
    const options = { signal: events.signal }
    stage.addEventListener('wheel', wheel, { ...options, passive: false })
    stage.addEventListener('pointerdown', down, options)
    stage.addEventListener('pointermove', move, options)
    stage.addEventListener('pointerup', end, options)
    stage.addEventListener('pointercancel', end, options)
    stage.addEventListener('lostpointercapture', end, options)
    window.addEventListener('blur', cancel, options)
    document.addEventListener('visibilitychange', cancel, options)
    return () => {
      events.abort()
      cancel()
    }
  }, [enabled, image.width, image.height, viewport.width, viewport.height, reset, panBy, straighten])

  return { stageRef, view, tilt, reset, zoomTo, panBy }
}
