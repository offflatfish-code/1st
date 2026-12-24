import { beforeEach, expect, test } from 'vitest'
import { useVisit } from '../src/world/visit'
import { rooms } from '../src/world/rooms'
import { stairs } from '../src/world/stairs'

const get = useVisit.getState
beforeEach(() => {
  const initial = useVisit.getInitialState()
  useVisit.setState({ ...initial, pose: { ...initial.pose }, input: { ...initial.input } }, true)
})

test('楼外不能直接进入教室', () => {
  get().travel('studio')
  expect(get().room).toBe('campus')
  expect(get().saved).toBeNull()
})

test('两次往返分别恢复本次楼外和大厅的位置、高度、朝向与镜头', () => {
  const { travel, setStairState } = get()
  for (const floor of [1, 2] as const) {
    const campus = { x: floor - 1.5, y: 0, z: 1.5, facing: 0.55, yaw: -0.32, pitch: 0.52, zoom: 1.1 }
    const outside = get().pose
    Object.assign(outside, campus)
    travel('hall')
    expect(get().floor).toBe(1)
    expect(get().pose).toEqual(rooms.hall.spawn)
    outside.z = 3.8
    const hall = { x: -2.5, y: floor === 1 ? 0 : stairs.rise, z: -2.8, facing: -0.6, yaw: 0.4, pitch: 0.7, zoom: 1.4 }
    const landing = get().pose
    Object.assign(landing, hall)
    setStairState(floor, false)
    travel('studio')
    expect(get().room).toBe('studio')
    expect(get().pose).toEqual(rooms.studio.spawn)
    landing.x = -1
    get().pose.x = -3
    setStairState(1, true)
    travel('studio')
    travel('campus')
    expect(get().room).toBe('studio')
    expect(get().saved).toEqual(campus)
    expect(get().hallSaved).toEqual(hall)
    travel('hall')
    expect(get().room).toBe('hall')
    expect(get().pose).toEqual(hall)
    expect(get().floor).toBe(floor)
    expect(get().hallSaved).toBeNull()
    setStairState(1, false)
    travel('campus')
    expect(get().room).toBe('campus')
    expect(get().pose).toEqual(campus)
    expect(get().saved).toBeNull()
  }
})

test('在跟随尚未结束时进门，逐段返回的是按下时看到的构图', () => {
  const { travel } = get()
  const exterior = { ...rooms.campus.spawn, yaw: 0.48 }
  useVisit.setState({ tracking: { ...exterior } })
  travel('hall')
  const framing = { ...rooms.hall.spawn, pitch: 0.61, zoom: 1.18 }
  Object.assign(get().tracking, framing)
  get().pose.zoom = 1.25
  travel('studio')
  get().tracking.pitch = 0.91
  travel('hall')
  expect(get().tracking).toEqual(framing)
  expect(get().pose.zoom).toBe(1.25)
  travel('campus')
  expect(get().tracking).toEqual(exterior)
})

test('楼梯上不能进出门，二楼不能直接出楼', () => {
  const { travel, beginPassage, setStairState } = get()
  travel('hall')
  setStairState(1, true)
  expect(get().onStairs).toBe(true)
  for (const target of ['studio', 'campus'] as const) {
    beginPassage(target)
    expect(get().passage).toBeNull()
    travel(target)
    expect(get().room).toBe('hall')
  }
  setStairState(2, false)
  beginPassage('campus')
  expect(get().passage).toBeNull()
  travel('campus')
  expect(get().room).toBe('hall')
})

test('转场先停步，拒绝重入和乱序提交，匹配目标后再切换', () => {
  const { travel, beginPassage, setStairState, resetCamera } = get()
  beginPassage('studio')
  expect(get().passage).toBeNull()
  travel('hall')
  get().input.x = 1
  get().input.z = -1
  get().pose.zoom = 1.4
  beginPassage('studio')
  expect(get().input).toEqual({ x: 0, z: 0 })
  beginPassage('campus')
  travel('campus')
  resetCamera()
  setStairState(2, true)
  expect(get().room).toBe('hall')
  expect(get().passage).toBe('studio')
  expect(get().pose.zoom).toBe(1.4)
  expect(get().floor).toBe(1)
  expect(get().onStairs).toBe(false)
  travel('studio')
  expect(get().room).toBe('studio')
  expect(get().passage).toBeNull()
  expect(get().hallSaved?.zoom).toBe(1.4)
})

test('柱脚和展框的突出部分在可走区域外', () => {
  for (const x of [-2.6, 2.6]) {
    const blocked = rooms.campus.obstacles.some(([cx, cz, w, d]) =>
      Math.abs(x - cx) <= w / 2 && Math.abs(0.17 - cz) <= d / 2)
    expect(blocked).toBe(true)
  }
  // A walker standing against the back limit should not put a hat through the relief.
  expect(rooms.studio.bounds[2] + 0.18 - 0.24).toBeGreaterThan(-2.36)
})
