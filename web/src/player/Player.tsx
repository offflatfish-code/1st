import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Shadow } from '@react-three/drei'
import {
  CapsuleCollider, RigidBody, useBeforePhysicsStep, useRapier,
  type RapierCollider, type RapierRigidBody,
} from '@react-three/rapier'
import type { Group } from 'three'
import { stairs, stepStairs } from '../world/stairs'
import { useVisit } from '../world/visit'
import { Avatar } from './Avatar'
import { velocity, steer, type Axis } from './movement'

const dt = 1 / 60
const radius = 0.18
const gap = 0.008

export function Player() {
  const pose = useVisit(s => s.pose)
  // A room change remounts the player. Floor changes keep the same active body.
  const [spawn] = useState<[number, number, number]>(() => [pose.x, pose.y, pose.z])
  const { world, rapier } = useRapier()
  const body = useRef<RapierRigidBody>(null)
  const capsule = useRef<RapierCollider>(null)
  const model = useRef<Group>(null)
  const figure = useRef<Group>(null)
  const marker = useRef<Group>(null)
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null)
  const motion = useRef<Axis>({ x: 0, z: 0 })
  const speed = useRef(0)

  const lastSize = useRef(1)
  useFrame(() => {
    const { viewing, onStairs } = useVisit.getState()
    if (marker.current) {
      // Tilt the shadow and foot ring with the incline. The body stays upright.
      marker.current.rotation.x = onStairs ? Math.atan2(stairs.rise, stairs.bottom - stairs.top) : 0
      marker.current.position.y = onStairs ? stairs.rise / (2 * stairs.steps) : 0
    }
    const progress = viewing?.transition.progress ?? 0
    const amount = Math.max(0, Math.min(1, (progress - 0.17) / 0.32))
    const scale = 1 - amount * amount * (3 - 2 * amount)
    if (figure.current && scale !== lastSize.current) {
      figure.current.scale.setScalar(scale)
      figure.current.visible = scale > 0
      lastSize.current = scale
    }
  })

  useEffect(() => {
    const kcc = world.createCharacterController(gap)
    kcc.setSlideEnabled(true)
    controller.current = kcc
    return () => {
      controller.current = null
      world.removeCharacterController(kcc)
    }
  }, [world])

  useBeforePhysicsStep(() => {
    const kcc = controller.current
    const rigid = body.current
    const collider = capsule.current
    if (!kcc || !rigid || !collider || !model.current) return
    const visit = useVisit.getState()
    if (visit.viewing || visit.passage || visit.pose !== pose) {
      motion.current.x = motion.current.z = speed.current = 0
      return
    }

    const v = velocity(motion.current, visit.input, pose.yaw, dt)
    motion.current = v
    if (!v.x && !v.z) {
      speed.current = 0
      return
    }

    // Only the fixed room geometry blocks movement. Ignore the player and door sensors.
    const flags = rapier.QueryFilterFlags
    kcc.computeColliderMovement(collider, { x: v.x * dt, y: 0, z: v.z * dt },
      flags.ONLY_FIXED | flags.EXCLUDE_SENSORS)
    const delta = kcc.computedMovement()
    // Ignore tiny sideways corrections when pushing straight into a wall.
    if (Math.hypot(delta.x, delta.z) < 0.03 * dt * Math.hypot(v.x, v.z)) {
      speed.current = 0
      return
    }
    const position = rigid.translation()
    const next = { x: position.x + delta.x, z: position.z + delta.z }
    const step = visit.room === 'hall'
      ? stepStairs(visit.floor, visit.onStairs, pose, next)
      : null
    pose.x = next.x
    pose.z = next.z
    if (step) pose.y = step.y
    rigid.setNextKinematicTranslation(pose)

    const actual = { x: delta.x / dt, z: delta.z / dt }
    pose.facing = steer(pose.facing, actual, dt)
    model.current.rotation.y = pose.facing
    speed.current = Math.hypot(actual.x, actual.z)
    if (step && (step.floor !== visit.floor || step.onStairs !== visit.onStairs)) {
      visit.setStairState(step.floor, step.onStairs)
    }
  })

  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={spawn}>
      {/* Leave clearance for the controller. The body origin stays under the feet. */}
      <CapsuleCollider ref={capsule} args={[0.5 - radius, radius]} position={[0, 0.51, 0]} />
      <group ref={figure}>
        <group ref={model} rotation-y={pose.facing}>
          <Avatar speed={speed} />
        </group>
        <group ref={marker}>
          <Shadow renderOrder={2} position-y={0.003} scale={[0.66, 0.51, 1]} color="#49362a" opacity={0.36} colorStop={0.12} />
          <mesh rotation-x={-Math.PI / 2} position-y={0.005} renderOrder={3}>
            <ringGeometry args={[0.29, 0.304, 64]} />
            <meshBasicMaterial color="#fffdf6" transparent opacity={0.78} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </RigidBody>
  )
}
