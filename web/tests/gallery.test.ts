import { beforeEach, expect, test } from 'vitest'
import { boardTilt, clampZoom, zoomAt } from '../src/gallery/useImageZoom'
import { OrthographicCamera, Vector3 } from 'three'
import { alignCamera, captureCamera, contain, readingArea } from '../src/gallery/focus'
import { useVisit } from '../src/world/visit'
import { studioSlots } from '../src/world/rooms'
import { stairs } from '../src/world/stairs'

const image = { width: 600, height: 800 }
const viewport = { width: 1000, height: 800 }
const fit = { scale: 1, x: 0, y: 0 }

beforeEach(() => useVisit.setState(useVisit.getInitialState(), true))

test('画板跟随拖动方向转动，按画幅归一化，极端拖动也始终看见正面', () => {
  const a = boardTilt(150, -120, image)
  const b = boardTilt(-150, 120, image)
  expect(a.yaw).toBeGreaterThan(10)
  expect(a.pitch).toBeGreaterThan(6)
  expect(b.yaw).toBeCloseTo(-a.yaw)
  expect(b.pitch).toBeCloseTo(-a.pitch)
  const small = boardTilt(75, -60, { width: 300, height: 400 })
  expect(small.yaw).toBeCloseTo(a.yaw)
  expect(small.pitch).toBeCloseTo(a.pitch)
  const far = boardTilt(10000, -10000, image)
  expect(far.yaw).toBeCloseTo(48)
  expect(far.pitch).toBeCloseTo(32)
})

test('画板回正时不改变大小，倾斜时最近的角仍在原图平面以内', () => {
  expect(boardTilt(0, 0, image).retreat).toBe(0)
  for (const { width, height } of [image, { width: 900, height: 440 }]) {
    const { yaw, pitch, retreat } = boardTilt(320, -235, { width, height })
    const rotation = new OrthographicCamera()
    rotation.rotation.set(pitch * Math.PI / 180, yaw * Math.PI / 180, 0, 'YXZ')
    for (const x of [-width / 2, width / 2]) for (const y of [-height / 2, height / 2]) {
      const corner = new Vector3(x, y, 0).applyQuaternion(rotation.quaternion)
      expect(corner.z - retreat).toBeLessThan(0.001)
    }
  }
})

test('横幅、竖幅与方图首次出现时完整等比显示', () => {
  expect(contain({ width: 1200, height: 600 }, viewport)).toEqual({ width: 1000, height: 500 })
  expect(contain({ width: 600, height: 1200 }, viewport)).toEqual({ width: 400, height: 800 })
  expect(contain({ width: 100, height: 100 }, viewport)).toEqual({ width: 800, height: 800 })
})

test('侧墙中心平滑移至画面中央，投影和原图匹配，退出时复原真实相机', () => {
  const cam = new OrthographicCamera(-500, 500, 400, -400, 0.1, 80)
  cam.zoom = 72
  cam.position.set(-5, 7, 12)
  cam.lookAt(0, 1, 0)
  cam.updateMatrixWorld()
  cam.updateProjectionMatrix()
  const before = captureCamera(cam)
  const slot = { ...studioSlots[2], yaw: Math.PI / 2 }
  const center = new Vector3(...slot.center)
  const start = center.clone().project(cam)
  alignCamera(cam, before, slot, image, viewport, 0.5)
  expect(center.clone().project(cam).x).toBeCloseTo(start.x * 0.5)
  alignCamera(cam, before, slot, image, viewport, 1)
  expect(cam.getWorldDirection(new Vector3()).x).toBeCloseTo(-1)
  expect(center.clone().project(cam).lengthSq() - center.clone().project(cam).z ** 2).toBeCloseTo(0)
  const size = contain(image, slot)
  expect(cam.zoom * size.height).toBeCloseTo(contain(image, readingArea(viewport)).height)
  alignCamera(cam, before, slot, image, viewport, 0)
  expect(cam.position.toArray()).toEqual(before.position.toArray())
  expect(cam.quaternion.toArray()).toEqual(before.rotation.toArray())
  expect(cam.zoom).toBe(72)
})

test('看图时不能转场，关闭后依次回到展墙、原楼层大厅和楼外', () => {
  const get = useVisit.getState
  const campus = { ...get().pose }
  get().travel('hall')
  get().setStairState(2, false)
  get().pose.y = stairs.rise
  const hall = { ...get().pose }
  get().travel('studio')
  get().pose.x = 2
  get().pose.facing = 0.6
  get().pose.zoom = 1.3
  get().input.z = -1
  const before = { ...get().pose }
  const order = [...get().wall.order]
  get().openWork(studioSlots[2].id)
  get().openWork(studioSlots[1].id)
  get().beginPassage('hall')
  expect(get().passage).toBeNull()
  get().startReading()
  get().resetCamera()
  get().travel('hall')
  expect(get().room).toBe('studio')
  expect(get().input.z).toBe(0)
  expect(get().pose).toEqual(before)
  expect(get().viewing?.slot.id).toBe(studioSlots[2].id)
  expect(get().viewing?.work.id).toBe(order[2])
  get().pose.yaw = 0.8
  get().wall.order.reverse()
  get().closeWork()
  get().travel('hall')
  expect(get().room).toBe('studio')
  get().finishReturn()
  expect(get().wall.order).toEqual(order)
  expect(get().pose).toEqual(before)
  get().beginPassage('hall')
  get().openWork(studioSlots[1].id)
  expect(get().viewing).toBeNull()
  get().travel('hall')
  expect(get().floor).toBe(2)
  expect(get().pose).toEqual(hall)
  get().setStairState(1, false)
  get().travel('campus')
  expect(get().pose).toEqual(campus)
})

test('101 与 201 各有四件不同成品，重复进教室仍能从同一展位打开同一幅画', () => {
  const get = useVisit.getState
  const firstVisit = new Map<number, string[]>()
  get().travel('hall')
  for (const floor of [1, 2, 2, 1] as const) {
    get().setStairState(floor, false)
    get().travel('studio')
    if (!firstVisit.has(floor)) firstVisit.set(floor, [...get().wall.order])
    const order = firstVisit.get(floor)!
    expect(order).toHaveLength(4)
    expect(get().wall.order).toEqual(order)
    get().openWork(studioSlots[0].id)
    expect(get().viewing?.work.id).toBe(order[0])
    get().startReading()
    get().closeWork()
    get().finishReturn()
    get().travel('hall')
  }
  expect(firstVisit.get(1)!.sort()).toEqual(['afternoon', 'courtyard', 'dawn', 'tide'])
  expect(new Set([...firstVisit.values()].flat()).size).toBe(8)
  get().travel('campus')
})

test('缩放上下限与留白边界', () => {
  expect(clampZoom({ scale: 0.2, x: 100, y: 50 }, image, viewport)).toEqual(fit)
  expect(clampZoom({ scale: 7, x: 2000, y: -3000 }, image, viewport))
    .toEqual({ scale: 5, x: 1000, y: -1600 })
  expect(clampZoom({ scale: 1.5, x: -20, y: 300 }, image, viewport))
    .toEqual({ scale: 1.5, x: 0, y: 200 })
})

test('以光标为中心缩放，退回全图时清空平移', () => {
  const point = { x: 70, y: -120 }
  const enlarged = zoomAt(fit, 2, point, image, viewport)
  expect(enlarged).toEqual({ scale: 2, x: -70, y: 120 })
  expect(zoomAt(enlarged, 3, point, image, viewport)).toEqual({ scale: 3, x: -140, y: 240 })
  expect(zoomAt(enlarged, 1, { x: 12, y: 25 }, image, viewport)).toEqual(fit)
})
