export type Axis = { x: number; z: number }

// Input is screen-relative. Preserve the length of partial joystick deflections.
export function velocity(v: Axis, input: Axis, yaw: number, dt: number): Axis {
  const length = Math.hypot(input.x, input.z)
  const speed = 2.4 / Math.max(1, length)
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const x = speed * (input.x * c + input.z * s)
  const z = speed * (input.z * c - input.x * s)
  const change = Math.hypot(x - v.x, z - v.z)
  const step = (length ? 15 : 23) * dt
  if (change <= step) return { x, z }
  return { x: v.x + (x - v.x) * step / change, z: v.z + (z - v.z) * step / change }
}

export function steer(facing: number, v: Axis, dt: number) {
  if (Math.hypot(v.x, v.z) < 0.03) return facing
  const delta = Math.atan2(-v.x, -v.z) - facing
  return facing + Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-18 * dt))
}
