import { expect, test } from 'vitest'
import { velocity, steer, type Axis } from '../src/player/movement'

const rest = { x: 0, z: 0 }
function walk(input: Axis, yaw = 0, fps = 60) {
  let v = rest
  for (let step = 0; step < fps; step++) v = velocity(v, input, yaw, 1 / fps)
  return v
}

test('斜行和直行的最高速度一致', () => {
  const v = walk({ x: 1, z: -1 })
  expect(Math.hypot(v.x, v.z)).toBeCloseTo(2.4)
  expect(walk({ x: 0, z: -1 }).z).toBeCloseTo(-2.4)
})
test('转动镜头之后仍朝屏幕上方走，摇杆可以慢走', () => {
  const v = walk({ x: 0, z: -0.5 }, Math.PI / 2)
  expect(v.x).toBeCloseTo(-1.2)
  expect(v.z).toBeCloseTo(0)
})
test('起步有过渡，松开后能完全停步', () => {
  const step = velocity(rest, { x: 1, z: 0 }, 0, 1 / 60)
  expect(step.x).toBeGreaterThan(0)
  expect(step.x).toBeLessThan(2.4)
  let v = { x: 2.4, z: 0 }
  for (let i = 0; i < 10; i++) v = velocity(v, rest, 0, 1 / 60)
  expect(v).toEqual(rest)
})
test('低帧率下行走速度不变，转身绕过角度分界线', () => {
  expect(walk({ x: -1, z: 0 }, 0, 30).x).toBeCloseTo(-2.4)
  const angle = steer(Math.PI - 0.1, { x: 0.2, z: 1 }, 1 / 60)
  expect(angle).toBeGreaterThan(Math.PI - 0.1)
  expect(steer(1, rest, 1 / 60)).toBe(1)
})
