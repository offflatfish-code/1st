import { expect, test } from 'vitest'
import { stairs, stepStairs, type Floor } from '../src/world/stairs'

const at = (z: number, x = stairs.x) => ({ x, z })

test.each([1, 2] as const)('从 %i 楼持续走到另一层，按坡度连续升降，只在平台换层一次', floor => {
  const dir = floor === 1 ? -1 : 1
  const other: Floor = floor === 1 ? 2 : 1
  let state = { floor, onStairs: false, y: floor === 1 ? 0 : stairs.rise }
  let prev = at(-dir * 2)
  for (let i = 1; i <= 100; i++) {
    const next = at(dir * (i - 50) / 25)
    const oldY = state.y
    state = stepStairs(state.floor, state.onStairs, prev, next)
    expect(state.floor).toBe(i < 95 ? floor : other)
    expect(state.onStairs).toBe(i > 5 && i < 95)
    expect(state.y).toBeCloseTo(Math.min(2.4, Math.max(0, (1.8 - next.z) * 2 / 3)))
    expect(Math.abs(state.y - oldY)).toBeLessThan(0.027)
    prev = next
  }
})

test.each([1, 2] as const)('从 %i 楼走到半途，横移后折返原平台', floor => {
  const end = floor === 1 ? stairs.bottom : stairs.top
  const halfway = stepStairs(floor, false, at(end), at(0))
  expect(halfway).toEqual({ floor, onStairs: true, y: 1.2 })
  const side = at(0, stairs.x - 0.4)
  expect(stepStairs(floor, true, at(0), side)).toEqual(halfway)
  expect(stepStairs(floor, true, side, at(end * 1.01)))
    .toEqual({ floor, onStairs: false, y: floor === 1 ? 0 : stairs.rise })
})

test.each([1, 2] as const)('从 %i 楼侧面、反向端口、栏杆外经过均不进入坡道', floor => {
  const end = floor === 1 ? stairs.bottom : stairs.top
  const outside = stairs.x - stairs.width / 2 - 0.01
  const landing = { floor, onStairs: false, y: floor === 1 ? 0 : stairs.rise }
  expect(stepStairs(floor, false, at(0, outside), at(0))).toEqual(landing)
  expect(stepStairs(floor, false, at(-end), at(0))).toEqual(landing)
  expect(stepStairs(floor, false, at(end, outside), at(0, outside))).toEqual(landing)
  expect(stepStairs(floor, false, at(end, outside), at(0))).toEqual(landing)
})
