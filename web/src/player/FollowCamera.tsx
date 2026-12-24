import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, Vector3, type OrthographicCamera } from 'three'
import { useVisit } from '../world/visit'
import { useSocial } from '../social/socialStore'
import { alignCamera, captureCamera, tapTolerance } from '../gallery/focus'

const clamp = MathUtils.clamp
export function FollowCamera() {
  const pose = useVisit(s => s.pose)
  const campus = useVisit(s => s.room === 'campus')
  const hall = useVisit(s => s.room === 'hall')
  const canvas = useThree(s => s.gl.domElement)
  const flight = useRef<ReturnType<typeof captureCamera> | null>(null)
  const pausedView = useRef<{ pose: typeof pose; width: number; height: number } | null>(null)
  const view = useVisit(s => s.tracking)
  const firstFrame = useRef(true)
  const target = useRef(new Vector3())
  const reduced = useRef(matchMedia('(prefers-reduced-motion: reduce)'))

  useEffect(() => {
    // Drei mounts its HTML siblings outside the canvas's immediate parent.
    const element = canvas.closest('main')!
    const fingers = new Map<number, [number, number]>()
    const targets = new Set<HTMLElement>()
    let pendingTap: number | null = null
    function pinch() {
      const [a, b] = fingers.values()
      return Math.max(12, Math.hypot(a[0] - b[0], a[1] - b[1]))
    }
    function start(e: PointerEvent) {
      const hit = e.target as HTMLElement
      if (useVisit.getState().viewing || useVisit.getState().passage || e.button !== 0 || fingers.size === 2 ||
          (hit !== canvas && !hit.classList.contains('work-target'))) return
      if (hit !== canvas) {
        hit.removeAttribute('data-pinched')
        targets.add(hit)
      }
      fingers.set(e.pointerId, [e.clientX, e.clientY])
      pendingTap = fingers.size === 1 && hit !== canvas ? e.pointerId : null
      if (fingers.size === 2) targets.forEach(el => el.setAttribute('data-pinched', ''))
      hit.setPointerCapture(e.pointerId)
    }
    function move(e: PointerEvent) {
      const old = fingers.get(e.pointerId)
      if (!old || useVisit.getState().viewing) return
      if (pendingTap === e.pointerId) {
        if (Math.hypot(e.clientX - old[0], e.clientY - old[1]) <= tapTolerance) return
        pendingTap = null
      }
      const before = fingers.size === 2 ? pinch() : 0
      fingers.set(e.pointerId, [e.clientX, e.clientY])
      if (before) pose.zoom = clamp(pose.zoom * pinch() / before, 0.8, 1.65)
      else {
        pose.yaw = clamp(pose.yaw - (e.clientX - old[0]) * 0.005, -0.93, 0.93)
        pose.pitch = clamp(pose.pitch + (e.clientY - old[1]) * 0.004, 0.29, 0.93)
      }
    }
    function end(e: PointerEvent) {
      fingers.delete(e.pointerId)
      if (pendingTap === e.pointerId) pendingTap = null
      if (!fingers.size) targets.clear()
    }
    function cancel() { fingers.clear(); targets.clear(); pendingTap = null }
    function wheel(e: WheelEvent) {
      const hit = e.target as HTMLElement
      if (useVisit.getState().viewing || useVisit.getState().passage ||
          (hit !== canvas && !hit.classList.contains('work-target'))) return
      e.preventDefault()
      pose.zoom = clamp(pose.zoom * Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.001)), 0.8, 1.65)
    }
    element.addEventListener('pointerdown', start)
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', end)
    element.addEventListener('pointercancel', end)
    element.addEventListener('lostpointercapture', end)
    element.addEventListener('wheel', wheel, { passive: false })
    const unsubscribe = useVisit.subscribe((state, previous) => {
      if ((state.viewing && !previous.viewing) || state.passage) cancel()
    })
    const dialog = document.querySelector('dialog')
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    dialog?.addEventListener('focusin', cancel)
    return () => {
      unsubscribe()
      element.removeEventListener('pointerdown', start)
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', end)
      element.removeEventListener('pointercancel', end)
      element.removeEventListener('lostpointercapture', end)
      element.removeEventListener('wheel', wheel)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
      dialog?.removeEventListener('focusin', cancel)
    }
  }, [canvas, pose])

  useFrame(({ camera, size }, delta) => {
    const cam = camera as OrthographicCamera
    const { viewing, passage, startReading, finishReturn } = useVisit.getState()
    if (passage) return
    if (firstFrame.current) {
      firstFrame.current = false
      // Project the saved framing into the current viewport, even after rotation.
      composeWalk(cam, size)
      pausedView.current = { pose: { ...pose }, width: size.width, height: size.height }
    }
    const paused = pausedView.current
    // Freeze the actual frame at inbox open, even halfway through damping.
    // A remote print needs neither a flight to its wall nor a flight back.
    if (useSocial.getState().inbox || viewing?.letterId) {
      if (!paused) pausedView.current = { pose: { ...pose }, width: size.width, height: size.height }
      return
    }
    if (viewing) {
      if (!flight.current) {
        flight.current = captureCamera(cam)
        pausedView.current = { pose: { ...pose }, width: size.width, height: size.height }
      } else if (paused && (paused.width !== size.width || paused.height !== size.height)) {
        // Reframe the frozen view for this viewport before the return flight.
        composeWalk(cam, size)
        flight.current = captureCamera(cam)
        paused.width = size.width
        paused.height = size.height
      } else if (viewing.phase === 'reading') {
        return
      }
      const { phase, transition, slot, work } = viewing
      const direction = phase === 'leaving' ? -1 : 1
      const advance = reduced.current.matches ? 1 : Math.min(delta, 0.08) / 0.5
      const p = transition.progress = clamp(transition.progress + advance * direction, 0, 1)
      // Allow the last part of the flight for matching the overlay to the 3D frame.
      const t = MathUtils.smootherstep(p, 0, 0.86)
      alignCamera(cam, flight.current, slot, work, size, t)
      const reader = document.getElementById('work-reader')
      if (reader) reader.style.opacity = String(MathUtils.smoothstep(p, 0.78, 1))
      if (p === 1 && phase === 'entering') startReading()
      if (p === 0 && phase === 'leaving') {
        flight.current = null
        finishReturn()
      }
      return
    }
    // A click may interrupt damping. Preserve the visible frame until the next input.
    if (paused) {
      if (paused.width === size.width && paused.height === size.height &&
          (Object.keys(pose) as (keyof typeof pose)[]).every(k => paused.pose[k] === pose[k])) return
      pausedView.current = null
    }
    const blend = reduced.current.matches ? 1 : 1 - Math.exp(-10 * delta)
    for (const k of ['x','y','z','pitch','yaw','zoom'] as const) view[k] += (pose[k] - view[k]) * blend
    composeWalk(cam, size)
  })

  function composeWalk(cam: OrthographicCamera, size: { width: number; height: number }) {
    const aspect = size.width / size.height
    const portrait = aspect < 1.12
    const span = hall ? Math.max(10.25, (portrait ? 10.25 : 14.1) / aspect) :
      portrait ? Math.max(10.3, (campus ? 6 : 7.85) / aspect) :
      Math.max(campus ? 10.8 : 9.35, (campus ? 15.85 : 14.2) / aspect)
    const zoom = size.height / span * view.zoom
    if (Math.abs(cam.zoom - zoom) > 0.001) {
      cam.zoom = zoom
      cam.updateProjectionMatrix()
    }
    // Keep the destination in view while leaving more space around the walker at high zoom.
    const follow = hall ? clamp(0.28 + (view.zoom - 1) * 0.85, 0.2, 1) :
      clamp((portrait ? 0.72 : 0.45) + (view.zoom - 1) * 0.66, 0.4, 1)
    const studioOffset = portrait && !campus ? -2.14 : 0
    // Both landings share a camera. The continuous incline, never the floor
    // switch, moves the view vertically. Leave room to see the return flight.
    const x = hall ? view.x * follow - 0.28 : (view.x - (campus ? 0.6 : 0.1)) * follow + studioOffset
    const z = hall ? view.z * follow - 0.7 : (view.z - (campus ? 2.65 : 2.25)) * follow + (campus ? 0.15 : 0.35)
    const focus = target.current.set(x, hall ? 1.18 + view.y * 0.74 : campus ? 1.84 : 1.27, z)
    focus.x += (view.x - x) * Math.max(0, view.zoom - 1)
    focus.z += (view.z - z) * Math.max(0, view.zoom - 1)
    focus.y -= Math.max(0, view.zoom - 1) * 0.78
    // Project the actual feet onto the camera axes. Constrain even while the
    // damped target catches up, including at the courtyard's four corners.
    const sy = Math.sin(view.yaw), cy = Math.cos(view.yaw)
    const sp = Math.sin(view.pitch), cp = Math.cos(view.pitch)
    const dx = pose.x - focus.x, dz = pose.z - focus.z
    const side = dx * cy - dz * sy
    const up = (pose.y + 0.5 - focus.y) * cp - (dx * sy + dz * cy) * sp
    const limitX = Math.max(0, (size.width / 2 - 22) / zoom - 0.34)
    const limitY = Math.max(0, (size.height / 2 - Math.min(115, size.height * 0.2)) / zoom - 0.6)
    const horizontal = side - clamp(side, -limitX, limitX)
    const vertical = up - clamp(up, -limitY, limitY)
    focus.x += cy * horizontal - sy * sp * vertical
    focus.z -= sy * horizontal + cy * sp * vertical
    focus.y += cp * vertical
    cam.position.set(focus.x + 22 * cp * sy, focus.y + 22 * sp, focus.z + 22 * cp * cy)
    cam.lookAt(focus)
    cam.updateMatrixWorld()
  }
  return null
}
