import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef, useState } from 'react'
import { MathUtils, Vector3, type Group } from 'three'
import { exitDoor, floorName, nearbyDoor, roomName, rooms, type Room } from './rooms'
import { useVisit } from './visit'

function RevolvingDoor() {
  const blades = useRef<Group>(null)
  useFrame((_, dt) => {
    if (blades.current && useVisit.getState().passage === 'hall' &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      blades.current.rotation.y += Math.min(dt, 0.05) * 5
    }
  })
  return <group position={[0, 0.85, -0.25]} scale={[1, 1, 0.52]}>
    <mesh position-y={-0.82}>
      <cylinderGeometry args={[0.77, 0.79, 0.064, 32]}/>
      <meshStandardMaterial color="#deb486"/>
    </mesh>
    <mesh>
      <cylinderGeometry args={[0.76, 0.76, 1.64, 32, 1, true, -Math.PI/2, Math.PI]}/>
      <meshStandardMaterial color="#84b2ab" transparent opacity={0.3} depthWrite={false}/>
    </mesh>
    <group ref={blades} rotation-y={0.48}>
      {[0,1,2,3].map(i => <group key={i} rotation-y={i * Math.PI/2}>
        <mesh position-z={0.36}>
          <boxGeometry args={[0.032, 1.63, 0.71]}/>
          <meshStandardMaterial color="#629a94" roughness={0.52}/>
        </mesh>
        <mesh position-z={0.7}>
          <boxGeometry args={[0.064, 1.65, 0.065]}/>
          <meshStandardMaterial color="#ffe2ae"/>
        </mesh>
      </group>)}
    </group>
  </group>
}

export function Door({ room, exit = false, fresh }: { room: Room; exit?: boolean; fresh?: boolean }) {
  const floor = useVisit(s => s.floor)
  const passage = useVisit(s => s.passage)
  const onStairs = useVisit(s => s.onStairs)
  const [x, z] = exit ? exitDoor : rooms[room].door
  const to: Room = exit ? 'campus' : rooms[room].to
  const action = exit ? '走出学院' : room === 'hall' ? '进入 ' + roomName(floor) :
    room === 'studio' ? '返回' + floorName(floor) : rooms.campus.action
  const [lit, setLit] = useState(false)
  const begin = useVisit(s => s.beginPassage)
  const point = useRef(new Vector3())
  const label = useRef<HTMLButtonElement>(null)
  const pose = useVisit(s => s.pose)
  const viewing = useVisit(s => !!s.viewing)
  useFrame(() => {
    if (room === 'hall') label.current?.classList.toggle('near', nearbyDoor(pose, floor) === to)
  })
  if (viewing || onStairs) return null
  const enter = () => begin(to)
  return <group position={[x, 0, z]}>
    {room === 'campus' && <RevolvingDoor/>}
    {/* This independent hit area fits the glass doors, without making the wall interactive. */}
    <mesh position={exit ? [0, 0.02, -0.12] : [0, 0.86, 0.03]} rotation-x={exit ? -Math.PI/2 : 0} onClick={e => {
      e.stopPropagation()
      if (e.delta < 6) enter()
    }} onPointerOver={() => setLit(true)} onPointerOut={() => setLit(false)}>
      <planeGeometry args={[1.52, exit ? 0.48 : 1.72]} />
      <meshBasicMaterial transparent opacity={lit ? 0.105 : 0} color="#ffda82" depthWrite={false}/>
    </mesh>
    <Html center position={exit ? [0, -0.23, 0.54] : [0, 1.33, 0.12]} zIndexRange={[5, 3]}
      calculatePosition={(object, camera, { width, height }) => {
        const v = object.getWorldPosition(point.current).project(camera)
        const left = (v.x + 1) * width / 2
        const top = (1 - v.y) * height / 2
        // A door outside the crop gets an edge control, not a pointer at a different exhibit.
        const outside = left < 55 || left > width - 55 || top < 78 || top > height - 82
        label.current?.classList.toggle('docked', outside)
        if (exit) {
          const feet = v.set(pose.x, pose.y, pose.z).project(camera)
          const screenY = MathUtils.clamp(top, 100, height - (height < 510 ? 34 : 125))
          let screenX = MathUtils.clamp(left, 78, width - 78)
          if (Math.abs((feet.x + 1) * width / 2 - screenX) < 90 &&
              Math.abs((1 - feet.y) * height / 2 - 22 - screenY) < 66) {
            screenX = screenX >= width / 2 ? 78 : width - 78
          }
          return [screenX, screenY]
        }
        const margin = Math.ceil((label.current?.offsetWidth ?? 154) / 2) + 9
        if (outside) return [width - margin, 101]
        const screenX = MathUtils.clamp(left, margin, width - margin)
        const hat = v.set(pose.x, pose.y + 1.04, pose.z).project(camera)
        const gap = Math.abs((hat.x + 1) * width / 2 - screenX)
        const limit = (1 - hat.y) * height / 2 - 39
        return [screenX, gap < 88 ? Math.max(82, Math.min(limit, top)) : top]
      }}>
      <button ref={label} className={'door-action' + (exit ? ' hall-exit' : '')} disabled={!!passage}
        aria-description={fresh === undefined ? undefined : fresh ? '有新作' : '暂无新作'}
        aria-label={action} onPointerEnter={() => setLit(true)}
        onPointerLeave={() => setLit(false)} onClick={enter}>
        {fresh && <span className="new-art" aria-hidden>新作</span>}
        {room === 'hall' && <kbd aria-hidden>E</kbd>}{action}
        <svg viewBox="0 0 20 20" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={room === 'studio' || exit ? 'M17 10H3m6-6-6 6 6 6' : 'M3 10h14m-6-6 6 6-6 6'}/>
        </svg>
      </button>
    </Html>
  </group>
}
