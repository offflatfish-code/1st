import { Html, RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { SRGBColorSpace, TextureLoader, Vector3, type OrthographicCamera, type Texture } from 'three'
import { studioSlots, type Slot } from '../world/rooms'
import { useVisit } from '../world/visit'
import type { Work } from './works'
import { courses } from './exhibition'
import { contain, tapTolerance } from './focus'

function Frame({ slot, work }: { slot: Slot; work: Work }) {
  const [loaded, setLoaded] = useState<{ src: string; texture: Texture }>()
  const preview = loaded?.src === work.preview ? loaded.texture : undefined
  const [hovered, hover] = useState(false)
  const [focused, focus] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const pressed = useRef<{ x: number; y: number } | null>(null)
  const edge = useRef(new Vector3())
  const lastMatrix = useRef('')
  const size = contain(work, slot)
  const viewing = useVisit(s => !!s.viewing)
  const fresh = useVisit(s => !s.seen.has(work.id))

  useEffect(() => {
    let alive = true
    const texture = new TextureLoader().load(work.preview, map => {
      map.colorSpace = SRGBColorSpace
      map.anisotropy = 4
      if (alive) setLoaded({ src: work.preview, texture: map })
    })
    return () => { alive = false; texture.dispose() }
  }, [work.preview])

  // Project the two edges onto the orthographic camera. This gives each button
  // the actual slanted footprint of the frame, including on a rotated wall.
  useFrame(({ camera }) => {
    const el = button.current
    if (!el || viewing) return
    const right = edge.current.set(Math.cos(slot.yaw), 0, -Math.sin(slot.yaw))
    const m = camera.matrixWorldInverse.elements
    const pixels = camera.zoom / 100
    const a = (m[0]*right.x + m[8]*right.z) * 1.404 * pixels
    const b = -(m[1]*right.x + m[9]*right.z) * 1.404 * pixels
    const c = -m[4] * 1.802 * pixels
    const d = m[5] * 1.802 * pixels
    const matrix = 'matrix(' + [a,b,c,d].map(n => n.toFixed(5)).join(', ') + ', 0, 0)'
    if (lastMatrix.current !== matrix) {
      el.style.transform = matrix
      lastMatrix.current = matrix
    }
  })

  const active = !viewing && (hovered || focused)
  return <group position={slot.center} rotation-y={slot.yaw}>
    <RoundedBox position-z={-0.106} args={[1.404, 1.802, 0.115]} radius={0.03} smoothness={2} castShadow>
      <meshStandardMaterial color="#b27249" roughness={0.92} emissive="#efab59" emissiveIntensity={active ? 0.42 : 0}/>
    </RoundedBox>
    <RoundedBox position-z={-0.036} args={[1.32, 1.72, 0.046]} radius={0.018} smoothness={1}>
      <meshStandardMaterial color="#fff9e7" roughness={0.91}/>
    </RoundedBox>
    <mesh>
      <planeGeometry args={[size.width, size.height]}/>
      <meshBasicMaterial key={preview?.uuid ?? 'loading'} map={preview ?? null} color={preview ? 'white' : '#ead6ba'} toneMapped={false}/>
    </mesh>
    {fresh && <mesh position={[0.53, -1.01, -0.08]} rotation-z={Math.PI / 4}>
      <boxGeometry args={[0.108, 0.108, 0.025]}/>
      <meshBasicMaterial color="#ffcb66" toneMapped={false}/>
    </mesh>}
    <Html center zIndexRange={[3, 1]} style={{ pointerEvents: 'none' }}>
      <button className="work-target" ref={button} data-slot={slot.id}
        aria-label={'查看作品《' + work.title + '》'} aria-haspopup="dialog"
        aria-description={courses[work.course].name + (fresh ? '，未看' : '，已看')}
        onPointerEnter={() => hover(true)} onPointerLeave={() => hover(false)}
        onFocus={() => focus(true)} onBlur={() => focus(false)}
        onPointerDown={e => {
          pressed.current = e.isPrimary ? { x: e.clientX, y: e.clientY } : null
        }}
        onPointerMove={e => {
          const start = pressed.current
          if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > tapTolerance) pressed.current = null
        }}
        onPointerCancel={() => { pressed.current = null }}
        onClick={e => {
          if (e.detail === 0 || (pressed.current && !button.current?.hasAttribute('data-pinched'))) {
            hover(false)
            useVisit.getState().openWork(slot.id)
          }
          pressed.current = null
        }}
      />
    </Html>
  </group>
}

// Keep type legible on a phone while aligning each course with its two frames.
function CourseName({ x, name }: { x: number; name: string }) {
  const label = useRef<HTMLSpanElement>(null)
  const anchor = useRef(new Vector3())
  const viewing = useVisit(s => !!s.viewing)
  return <Html center position={[x, 2.93, -2.59]} zIndexRange={[2, 1]} style={{ pointerEvents: 'none' }}
    calculatePosition={(object, camera, { width, height }) => {
      const v = object.getWorldPosition(anchor.current).project(camera)
      const left = (v.x + 1) * width / 2
      const top = (1 - v.y) * height / 2
      const m = camera.matrixWorldInverse.elements
      const zoom = (camera as OrthographicCamera).zoom
      const font = Math.min(24, Math.max(11, zoom * 0.204))
      const margin = font * (width <= 660 ? 2.4 : 4.8) + 6
      // Let the label slide along its own rail while half the course is visible.
      const shift = Math.max(margin - left, Math.min(0, width - margin - left))
      if (label.current) {
        const style = label.current.style
        style.transform = 'rotate(' + Math.atan2(-m[1], m[0]).toFixed(4) + 'rad)'
        style.fontSize = font.toFixed(1) + 'px'
        style.visibility = Math.abs(shift) > zoom * m[0] ? 'hidden' : ''
      }
      return [left + shift, top - shift * m[1] / m[0]]
    }}>
    <span ref={label} className="course-name" hidden={viewing}>{name}</span>
  </Html>
}

export function ArtworkWall() {
  const order = useVisit(s => s.wall.order)
  const workById = useVisit(s => s.catalogue.byId)
  const display = order.map(id => workById.get(id))
  return <>
    {display.map((work, i) => {
      const slot = studioSlots[i]
      if (!work || !slot || display[i - 1]?.course === work.course) return null
      const last = display[i + 1]?.course === work.course ? studioSlots[i + 1] : slot
      return <CourseName key={work.course} x={(slot.center[0]+last.center[0])/2} name={courses[work.course].name}/>
    })}
    {studioSlots.map((slot, i) => {
      const work = display[i]
      return work ? <Frame key={slot.id} slot={slot} work={work}/> : null
    })}
  </>
}
