import { useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { tapTolerance } from '../gallery/focus'
import { hasUnread, useSocial } from '../social/socialStore'
import { useVisit } from '../world/visit'

// 试接简模。脚心原点，帽顶 1H，朝向 -Z，背包在 +Z。
const shapes = {
  oval: new SphereGeometry(0.5, 20, 14),
  soft: new RoundedBoxGeometry(1, 1, 1, 2, 0.34),
  loop: new TorusGeometry(0.44, 0.06, 8, 24),
}
type XYZ = [number, number, number]
type Piece = [shape: keyof typeof shapes, color: string, size: XYZ, center: XYZ, rotation?: XYZ]

// 按关节合并静态部件。移动时只更新七个网格，材质和几何在进出教室时复用。
const clay = new MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
function assemble(parts: Piece[]) {
  return mergeGeometries(parts.map(([shape, shade, size, center, rotation = [0, 0, 0]]) => {
    const base = shapes[shape]
    const geometry = base.index ? base.toNonIndexed() : base.clone()
    const color = new Color(shade)
    const colors = new Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3)
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, color.r, color.g, color.b)
    geometry.setAttribute('color', colors)
    geometry.scale(...size).rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2])
    return geometry.translate(...center)
  }))
}

const skin = '#f7bc8d'
const hair = '#54342c'
const wool = '#ffedc5'
const leather = '#a4522a'
const caramel = '#ce7839'
const torso: Piece[] = [
  ['soft', wool, [0.305, 0.335, 0.245], [0, 0.373, 0]],
  ['oval', '#edbb73', [0.253, 0.073, 0.232], [0, 0.521, 0]],
  ['oval', skin, [0.39, 0.37, 0.358], [0, 0.699, -0.008]],
  ['oval', hair, [0.416, 0.386, 0.343], [0, 0.739, 0.047]],
  ['oval', hair, [0.252, 0.103, 0.113], [-0.06, 0.81, -0.128], [0, 0, 0.29]],
  ['oval', hair, [0.133, 0.105, 0.09], [0.11, 0.807, -0.111], [0, 0, -0.35]],
  ['oval', skin, [0.041, 0.037, 0.034], [0, 0.647, -0.18]],
  ['oval', '#b33920', [0.437, 0.085, 0.416], [0, 0.848, 0.003]],
  ['oval', '#eb502a', [0.501, 0.189, 0.466], [0.016, 0.888, 0.01], [0, 0, -0.122]],
  ['oval', '#c83d21', [0.047, 0.054, 0.047], [-0.009, 0.973, 0.006]],
  // 书包的提手、包盖、前袋
  ['loop', leather, [0.092, 0.09, 0.13], [0, 0.491, 0.153]],
  ['soft', leather, [0.232, 0.242, 0.118], [0, 0.382, 0.149]],
  ['soft', caramel, [0.237, 0.106, 0.073], [0, 0.452, 0.183]],
  ['soft', '#be692e', [0.165, 0.084, 0.052], [0, 0.331, 0.207]],
]
for (const sign of [-1, 1]) {
  torso.push(
    ['oval', hair, [0.088, 0.176, 0.146], [sign * 0.166, 0.75, -0.048]],
    ['oval', skin, [0.066, 0.078, 0.054], [sign * 0.185, 0.657, -0.02]],
    ['oval', '#391f1e', [0.029, 0.047, 0.022], [sign * 0.066, 0.68, -0.176]],
    ['oval', '#ee886e', [0.049, 0.024, 0.016], [sign * 0.11, 0.647, -0.148], [0, -sign * 0.64, 0]],
    ['loop', leather, [0.302, 0.27, 0.3], [sign * 0.097, 0.398, 0.009], [0, Math.PI / 2, 0]],
    ['soft', '#6d3821', [0.03, 0.075, 0.017], [sign * 0.064, 0.423, 0.222]],
    ['oval', '#ffc663', [0.021, 0.021, 0.012], [sign * 0.064, 0.406, 0.232]],
  )
}
const body = assemble(torso)
const sleeve = assemble([
  ['soft', wool, [0.102, 0.205, 0.114], [0, -0.068, 0]],
  ['oval', skin, [0.087, 0.092, 0.093], [0, -0.181, 0]],
])
const pants = assemble([['soft', '#536e82', [0.124, 0.203, 0.137], [0, -0.076, 0]]])
// Both faces have a fold and a wax seal, so the letter reads from either side.
const envelope = assemble([
  ['soft', '#e6af60', [0.354, 0.24, 0.034], [0, 0, 0]],
  ['soft', '#fff3cd', [0.343, 0.229, 0.047], [0, 0, 0]],
  ['soft', '#bb8050', [0.206, 0.016, 0.053], [-0.08, 0.045, 0], [0, 0, -0.59]],
  ['soft', '#bb8050', [0.206, 0.016, 0.053], [0.08, 0.045, 0], [0, 0, 0.59]],
  ['oval', '#c54625', [0.078, 0.078, 0.096], [0, -0.01, 0]],
])
const shoe = assemble([
  ['soft', leather, [0.132, 0.084, 0.182], [0, -0.005, -0.022]],
  ['soft', '#ffdfa7', [0.135, 0.029, 0.188], [0, -0.0465, -0.022]],
])

export function Avatar({ speed }: { speed: RefObject<number> }) {
  const unread = useSocial(hasUnread)
  const walking = useVisit(s => !s.viewing && !s.hanging && !s.passage)
  const carrying = unread && walking
  const upper = useRef<Mesh>(null!)
  const arms = useRef<Mesh[]>([])
  const legs = useRef<Mesh[]>([])
  const feet = useRef<Mesh[]>([])
  const phase = useRef(0)
  const stride = useRef(0)
  const motion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), [])

  useFrame(({ clock }, delta) => {
    const pace = Math.min(1, speed.current / 1.5)
    stride.current += (pace - stride.current) * (1 - Math.exp(-20 * delta))
    phase.current += Math.min(delta, 0.08) * Math.min(13, speed.current * 10)
    const swing = Math.sin(phase.current) * stride.current
    const lift = Math.cos(phase.current) * stride.current
    upper.current.position.y = motion.matches ? 0
      : 0.012 * lift * lift + 0.003 * Math.sin(clock.elapsedTime * 2.8) * (1 - stride.current)
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? -1 : 1
      const angle = sign * swing * 0.63
      arms.current[i].rotation.x = -angle * 0.8
      legs.current[i].rotation.x = angle
      // 支撑脚始终水平贴地，只有向前摆动的脚抬起。
      legs.current[i].position.y = 0.061 + 0.18 * Math.cos(angle) + 0.038 * Math.max(0, sign * lift)
      feet.current[i].rotation.x = -angle
    }
  })

  return (
    <group dispose={null} onClick={carrying ? e => {
      e.stopPropagation()
      if (e.delta <= tapTolerance && !document.querySelector('dialog[open]')) useSocial.getState().showInbox(true)
    } : undefined}>
      <mesh ref={upper} geometry={body} material={clay} castShadow>
        {[-1, 1].map((side, i) => (
          <mesh key={side} ref={node => { if (node) arms.current[i] = node }}
            geometry={sleeve} material={clay} castShadow
            position={[side * 0.158, 0.459, 0]} rotation={[0, 0, side * 0.125]}>
            {carrying && side === 1 && <mesh geometry={envelope} material={clay} castShadow
              position={[0.175, -0.177, 0.016]} rotation={[-0.26, 0, -0.36]} />}
          </mesh>
        ))}
      </mesh>
      {[-1, 1].map((side, i) => (
        <mesh key={side} ref={node => { if (node) legs.current[i] = node }}
          geometry={pants} material={clay} castShadow position={[side * 0.072, 0.241, 0]}>
          <mesh ref={node => { if (node) feet.current[i] = node }}
            geometry={shoe} material={clay} castShadow position={[0, -0.18, 0]} />
        </mesh>
      ))}
    </group>
  )
}
