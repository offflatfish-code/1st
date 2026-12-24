import { useEffect, useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { Shadow } from '@react-three/drei'
import { CanvasTexture, SRGBColorSpace, Vector3, type WebGLProgramParametersWithUniforms } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { ClayKit } from './World'
import { Door } from './Door'
import { rooms, type Footprint } from './rooms'
import { stairs, type Floor } from './stairs'
import { useVisit } from './visit'
import { hasNewWorks } from '../gallery/exhibition'

const { x, width, top, bottom, rise, steps } = stairs
const edge = x - width / 2
const run = bottom - top
const [left, right, back, front] = rooms.hall.bounds
const [door] = rooms.hall.door
const benchWindow = { cx: 0.15, cy: 1.54, w: 1.95, h: 1.13 }
const bays = {
  1: [benchWindow],
  2: [benchWindow, { cx: x, cy: 1.48, w: 1.63, h: 1.28 }],
}
const cream = '#ffebcb', oak = '#b67143', teal = '#416d66', clay = '#b85637'
const accent = (floor: Floor) => floor === 1 ? clay : teal

// A single open stairwell. The landing never disappears during a floor change.
function buildFlight({ box, post, add }: ClayKit) {
  const step = run / steps, height = rise / steps
  for (let i = 0; i < steps; i++) {
    const z = bottom - (i + 0.5) * step
    const y = (i + 0.5) * height
    box('#ebc08c', x, y - height * 0.68, z, width, height * 1.24, step, 0.012)
    box('#ffe0ad', x, y - 0.018, z, width + 0.025, 0.036, step + 0.022, 0.01)
    box('#ce8651', x, y - 0.027, z + step / 2, width, 0.034, 0.024, 0.006)
  }
  const angle = Math.atan2(rise, run)
  const length = Math.hypot(rise, run)
  for (const side of [edge, right]) {
    for (const h of [-0.055, 0.64]) {
      const rail = new RoundedBoxGeometry(0.116, h < 0 ? 0.18 : 0.105, length + 0.12, 2, 0.038)
      add(rail.rotateX(angle), h < 0 ? oak : clay, side, rise / 2 + h, (top + bottom) / 2)
    }
    for (let i = 0; i <= steps; i += 3) {
      const z = bottom - step * i
      post(cream, side, height * i + 0.303, z, i % steps ? 0.035 : 0.065, 0.69)
    }
  }
  box('#e5bb8a', x, rise - 0.152, (back + top) / 2 - 0.08, width + 0.16, 0.3, top - back + 0.2, 0.045)
  box('#f9dfb3', x, rise - 0.033, (back + top) / 2 - 0.04, width + 0.04, 0.066, top - back + 0.1, 0.015)
  for (let i = 0; i <= 3; i++) post(cream, right, rise + 0.29, top - i * 0.585, 0.044, 0.59)
  box(oak, right, rise + 0.6, top - 0.91, 0.1, 0.1, 1.9, 0.035)
}

function buildDeck(kit: ClayKit, floor: Floor) {
  const { platform, box, post, add } = kit
  const ground = floor === 1
  const end = ground ? right : edge
  platform(ground ? '#efcf9e' : '#f3d8ae', end - left + 0.46, front - back + 0.48, 0,
    0.37, (left + end) / 2, 0.25)
  for (let i = 1; i < (ground ? 8 : 6); i++) {
    box('#dfb986', left + i * 1.18, 0.001, 0, 0.012, 0.002, 7.39)
  }
  for (let i = -2; i <= 2; i++) {
    box('#dfb986', (left + end) / 2, 0.001, i * 1.25, end - left + 0.12, 0.002, 0.012)
  }
  // Inlaid chevrons at the open end point into the flight on both landings.
  const direction = ground ? 1 : -1
  for (const side of [-1, 1]) {
    for (const k of [0, 1]) {
      const mark = new RoundedBoxGeometry(0.38, 0.014, 0.093, 1, 0.007)
      add(mark.rotateY(-direction * side * 0.54), accent(floor),
        x + side * 0.15, 0.011, direction * (bottom + 0.53 + k * 0.28))
    }
  }
  if (ground) {
    // Recessed supports under the upper landing and the cutaway main entrance.
    box('#dcaa77', x, 1.09, (back + top) / 2, width, 2.18, top - back, 0.055)
    box('#ffe3bc', 0, 0.022, 3.56, 1.75, 0.04, 0.52, 0.02)
    box(teal, 0, 0.045, 3.56, 1.56, 0.02, 0.35)
    for (const s of [-1,1]) {
      post('#f3bf83', s * 0.9, 0.22, 3.63, 0.09, 0.44)
      post(clay, s * 0.9, 0.46, 3.63, 0.1, 0.065)
    }
  } else {
    // Upper gallery railing, opening only onto the landing at the back.
    for (let i = 0; i <= 10; i++) post(cream, edge, 0.325, top + i * 0.54, 0.036, 0.65)
    box(teal, edge, 0.66, (top + front) / 2, 0.098, 0.105, front - top + 0.08, 0.035)
  }
}

function buildInterior(kit: ClayKit, floor: Floor) {
  const { box, pot, entrance, windowBay, post } = kit
  const end = floor === 1 ? edge : right
  const trim = accent(floor)
  const center = (end + left) / 2
  const span = end - left + 0.42
  box('#fbe7c6', center, 1.32, back - 0.14, span, 2.64, 0.29, 0.085)
  box(trim, center, 2.62, back - 0.14, span + 0.04, 0.12, 0.34, 0.045)
  box('#d49c69', center, 0.107, back + 0.022, span - 0.17, 0.21, 0.08, 0.02)
  box('#f7d3a5', left - 0.08, 0.23, 0, 0.22, 0.46, 7.54, 0.07)
  box('#edbc8c', left - 0.08, 0.54, -2.29, 0.23, 1.08, 2.84, 0.08)
  for (const s of [-1, 1]) {
    box('#fff0cd', door + s * 1.13, 1.295, back + 0.014, 0.099, 2.58, 0.102, 0.034)
  }
  box('#e5b780', door, 1.018, back + 0.035, 1.87, 2.04, 0.109, 0.052)
  entrance(door, back + 0.11)
  box(trim, door, 1.932, back + 0.12, 1.98, 0.183, 0.28, 0.043)
  for (const { cx, cy, w, h } of bays[floor]) windowBay(cx, cy, back + 0.013, w, h)
  // Bench, book stack and greenery. Keep an uninterrupted route to the stairs.
  for (const offset of [-0.69,0.69]) box(oak, 0.17 + offset, 0.2, -3.13, 0.175, 0.4, 0.53, 0.03)
  box(oak, 0.17, 0.415, -3.15, 2.04, 0.12, 0.67, 0.05)
  box('#edbf78', 0.17, 0.5, -3.16, 1.97, 0.11, 0.61, 0.049)
  box(teal, -0.38, 0.594, -3.1, 0.45, 0.078, 0.36, 0.014)
  box(cream, -0.37, 0.665, -3.13, 0.405, 0.07, 0.33, 0.014)
  pot(-4.37, 0, -3.04, 1.02, floor + 1)
  pot(-4.38, 0, 2.92, 1.24, floor - 1)
  pot(0.86, 0.55, -3.18, 0.54, floor + 2)
  for (const sign of [-1,1]) post(cream, door + sign * 0.831, 0.95, back + 0.14, 0.069, 1.86)
}

function HallColliders() {
  // Never unmount the walls with the visible floor. Only the open end at
  // the appropriate height is passable; the sloping floor is sampled in Player.
  const barriers: Footprint[] = [
    [left - 0.1, 0, 0.2, 8], [right + 0.1, 0, 0.2, 8],
    [0, back - 0.1, 11, 0.2], [0, front + 0.1, 11, 0.2],
    [edge, (top + bottom) / 2, 0.12, run + 0.08],
  ]
  return <RigidBody type="fixed" colliders={false}>
    {barriers.map(([cx, cz, w, d], i) =>
      <CuboidCollider key={i} position={[cx, 2, cz]} args={[w/2, 2.1, d/2]}/>)}
    <CuboidCollider position={[x, 0.69, (back + top)/2]} args={[width/2, 0.7, (top - back)/2]}/>
    <CuboidCollider position={[edge, rise + 0.5, (front + bottom)/2]} args={[0.06, 0.65, (front - bottom)/2]}/>
    {[0, rise].map(y => rooms.hall.obstacles.map(([cx, cz, w, d], i) =>
      <CuboidCollider key={y + ':' + i} position={[cx, y + 0.58, cz]} args={[w/2, 0.58, d/2]}/>))}
  </RigidBody>
}

function Plaque({ floor }: { floor: Floor }) {
  const texture = useMemo(() => {
    const panel = document.createElement('canvas')
    panel.width = 384
    panel.height = 128
    const ctx = panel.getContext('2d')!
    ctx.font = 'bold 109px Arial'
    ctx.textAlign = 'center'
    ctx.fillStyle = accent(floor)
    ctx.fillText(floor + '01', 192, 103)
    const tex = new CanvasTexture(panel)
    tex.colorSpace = SRGBColorSpace
    tex.anisotropy = 4
    return tex
  }, [floor])
  useEffect(() => () => texture.dispose(), [texture])
  return <mesh position={[door, 2.315, back + 0.092]} renderOrder={3}>
    <planeGeometry args={[1.44, 0.48]}/>
    <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false}/>
  </mesh>
}

// These two small maps live only in the hall, independently of the building material.
function lightMap(surface: 'glass' | 'floor') {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  if (surface === 'glass') {
    const light = ctx.createRadialGradient(112, 107, 6, 123, 121, 181)
    light.addColorStop(0, '#fff7cb')
    light.addColorStop(0.55, '#ffe8a1')
    light.addColorStop(1, '#ffba67')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, 256, 256)
    const shade = ctx.createLinearGradient(0, 0, 0, 256)
    shade.addColorStop(0, 'rgba(138,76,37,.48)')
    shade.addColorStop(0.12, 'rgba(177,81,14,.13)')
    shade.addColorStop(0.34, 'rgba(255,182,44,0)')
    shade.addColorStop(0.8, 'rgba(255,182,44,.02)')
    shade.addColorStop(1, 'rgba(158,84,36,.29)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 256, 256)
  } else {
    // Two soft pools widen away from the threshold, separated by the door stile.
    const falloff = ctx.createLinearGradient(0, 0, 0, 250)
    falloff.addColorStop(0, 'rgba(255,245,181,.94)')
    falloff.addColorStop(0.28, 'rgba(255,228,139,.66)')
    falloff.addColorStop(1, 'rgba(255,208,100,0)')
    ctx.fillStyle = falloff
    ctx.filter = 'blur(10px)'
    ctx.translate(128, 0)
    for (const sign of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(sign * 7, -35)
      ctx.lineTo(sign * 57, -35)
      ctx.lineTo(sign * 116, 236)
      ctx.lineTo(sign * 11, 236)
      ctx.fill()
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function StudioLight({ floor }: { floor: Floor }) {
  const glass = useMemo(() => lightMap('glass'), [])
  const spill = useMemo(() => lightMap('floor'), [])
  useEffect(() => () => { glass.dispose(); spill.dispose() }, [glass, spill])
  // Depth-test behind the muntins and handles. Limit bounce near the walker.
  const pane = { map: glass, transparent: true, depthWrite: false, toneMapped: false }
  return <>
    {bays[floor].map(({ cx, cy, w, h }) =>
      <group key={cx} position={[cx, cy, back]}>
        <mesh position-z={0.13} renderOrder={2}>
          <planeGeometry args={[w - 0.044, h - 0.035]}/>
          <meshBasicMaterial {...pane} opacity={0.96}/>
        </mesh>
        <pointLight color="#ffbf64" position={[0, -0.13, 0.73]} intensity={0.83} distance={1.76} decay={0}/>
      </group>)}
    <group position={[door, 0, back]}>
      {[-1, 1].map(sign => <mesh key={sign} position={[sign * 0.35, 0.88, 0.186]} renderOrder={2}>
        <planeGeometry args={[0.588, 1.546]}/>
        <meshBasicMaterial {...pane} opacity={0.93}/>
      </mesh>)}
      <mesh position={[0, 0.03, 0.168]} renderOrder={2}>
        <planeGeometry args={[1.35, 0.034]}/>
        <meshBasicMaterial {...pane}/>
      </mesh>
      <mesh position={[0, 0.006, 1.165]} rotation-x={-Math.PI/2} renderOrder={2}>
        <planeGeometry args={[2.83, 2]}/>
        <meshBasicMaterial {...pane} map={spill}/>
      </mesh>
      <pointLight color="#ffbf64" position={[0, 0.7, 0.63]} intensity={0.62} distance={1.55} decay={0}/>
    </group>
  </>
}

type Factory = () => ClayKit

// A soft contact under the plinth leaves the floor edges readable on a light background.
function PlinthShadow({ floor }: { floor: Floor }) {
  const end = floor === 1 ? right : edge
  const width = end - left + 2.8, depth = front - back + 2.8
  const texture = useMemo(() => {
    const panel = document.createElement('canvas')
    panel.width = 640
    panel.height = 512
    const ctx = panel.getContext('2d')!
    ctx.scale(panel.width / width, panel.height / depth)
    ctx.fillStyle = 'rgba(93, 58, 31, .23)'
    ctx.beginPath()
    ctx.roundRect(1.27, 1.28, width - 2.54, depth - 2.56, 0.24)
    for (const blur of [7, 24]) {
      ctx.filter = 'blur(' + blur + 'px)'
      ctx.fill()
    }
    return new CanvasTexture(panel)
  }, [width, depth])
  useEffect(() => () => texture.dispose(), [texture])
  return <mesh rotation-x={-Math.PI/2} position={[(left + end)/2, -0.4, 0]}>
    <planeGeometry args={[width, depth]}/>
    <meshBasicMaterial map={texture} transparent depthWrite={false}/>
  </mesh>
}

function ClayPart({ createKit, draw, floor }: {
  createKit: Factory; draw: (kit: ClayKit, floor: Floor) => void; floor: Floor
}) {
  const geometry = useMemo(() => {
    const kit = createKit()
    draw(kit, floor)
    return kit.finish()
  }, [createKit, draw, floor])
  useEffect(() => () => geometry.dispose(), [geometry])
  // Orthographic view-space distances are measured in H. Fade only fragments
  // in front of the walker, including an oblique view through the balcony.
  const walker = useMemo(() => new Vector3(), [])
  function cutaway(shader: WebGLProgramParametersWithUniforms) {
    shader.uniforms.walker = { value: walker }
    shader.fragmentShader = 'uniform vec3 walker;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float ahead = smoothstep(0.16, 0.5, -vViewPosition.z - walker.z);
       float clear = smoothstep(0.52, 0.92, length(vViewPosition.xy + walker.xy));
       diffuseColor.a *= mix(1.0, 0.085 + 0.915 * clear, ahead);
       #include <opaque_fragment>`)
  }
  return <mesh geometry={geometry} castShadow receiveShadow renderOrder={draw === buildDeck ? 1 : 0}
    onBeforeRender={(_gl, _scene, camera) => {
      const { pose } = useVisit.getState()
      walker.set(pose.x, pose.y + 0.52, pose.z).applyMatrix4(camera.matrixWorldInverse)
    }}>
    <meshStandardMaterial vertexColors roughness={0.91} transparent onBeforeCompile={cutaway}/>
  </mesh>
}

export function Hall({ createKit }: { createKit: Factory }) {
  const floor = useVisit(s => s.floor)
  const fresh = useVisit(s => hasNewWorks(s.floor, s.visits, s.catalogue.items))
  return <>
    <HallColliders/>
    <ClayPart createKit={createKit} draw={buildFlight} floor={1}/>
    <group position-y={floor === 1 ? 0 : rise}>
      <PlinthShadow floor={floor}/>
      <ClayPart createKit={createKit} draw={buildDeck} floor={floor}/>
      <ClayPart createKit={createKit} draw={buildInterior} floor={floor}/>
      {rooms.hall.obstacles.map(([cx, cz, w, d], i) =>
        <Shadow key={i} renderOrder={2} position={[cx, 0.006, cz]} scale={[w*1.65, d*1.7, 1]} opacity={0.22} color="#6b4326"/>)}
      <Plaque floor={floor}/>
      {fresh && <StudioLight floor={floor}/>}
      <Door room="hall" fresh={fresh}/>
      {floor === 1 && <Door room="hall" exit/>}
    </group>
  </>
}
