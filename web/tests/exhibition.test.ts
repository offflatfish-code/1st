import { beforeEach, expect, test } from 'vitest'
import { works } from '../src/gallery/works'
import { arrangeWall, hasNewWorks } from '../src/gallery/exhibition'
import { readSeen } from '../src/gallery/seenWorks'
import { useVisit } from '../src/world/visit'
import { studioSlots } from '../src/world/rooms'

const get = useVisit.getState

beforeEach(() => {
  const initial = useVisit.getInitialState()
  useVisit.setState({ ...initial, pose: { ...initial.pose }, input: { ...initial.input } }, true)
  get().travel('hall')
})

test('每门课先挂未看作品，优先呈现仍有新作的课程，全部看完也保留四个展位', () => {
  const seen = new Set(['dawn', 'tide', 'afternoon'])
  const order = arrangeWall(1, seen)
  expect(order.slice(0, 2)).toEqual(['courtyard', 'dawn'])
  seen.add('courtyard')
  expect(new Set(arrangeWall(1, seen))).toEqual(seen)
  const updated = works.map(work => work.id === 'dawn' ? { ...work, id: 'sunrise' } : work)
  expect(arrangeWall(1, seen, updated)[0]).toBe('sunrise')
})

test('只有成功进门才撤去本教室提示，单件作品仍未看，重置后两间教室都恢复提醒', () => {
  const fresh = (floor: 1 | 2) => hasNewWorks(floor, get().visits)
  expect(fresh(1)).toBe(true)
  get().setStairState(1, true)
  get().travel('studio')
  expect(fresh(1)).toBe(true)
  get().setStairState(1, false)
  get().beginPassage('studio')
  expect(fresh(1)).toBe(true)
  get().travel('studio')
  expect(fresh(1)).toBe(false)
  expect(fresh(2)).toBe(true)
  get().travel('hall')
  get().setStairState(2, false)
  get().travel('studio')
  get().travel('hall')
  expect(fresh(2)).toBe(false)
  expect(fresh(1)).toBe(false)
  expect(get().seen.size).toBe(0)
  get().resetSeen()
  expect(fresh(1)).toBe(true)
  expect(fresh(2)).toBe(true)
})

test('只在对应教室新增或替换成品后重新亮灯，改序、撤下或补过程稿不触发', () => {
  get().travel('studio')
  get().travel('hall')
  get().setStairState(2, false)
  get().travel('studio')
  const { visits } = get()
  const updated = works.map(work => work.id === 'dawn' ? { ...work, id: 'sunrise' } : work)
  expect(hasNewWorks(1, visits, updated)).toBe(true)
  expect(hasNewWorks(2, visits, updated)).toBe(false)
  expect(hasNewWorks(1, visits, [...works, { ...works[0], id: 'extra' }])).toBe(true)
  expect(hasNewWorks(1, visits, works.slice(1).reverse().map(w => ({ ...w, process: [] })))).toBe(false)
  expect(hasNewWorks(1, visits, [])).toBe(false)
})

test('损坏或混杂的本地记录不阻止逛展', () => {
  expect(readSeen('{')).toEqual(new Set())
  expect(readSeen('{}')).toEqual(new Set())
  expect(readSeen('["dawn","dawn",3,{},null]')).toEqual(new Set(['dawn']))
})

test('两间教室各有两门课，成对展出，既有带过程稿的成品也有独立成品', () => {
  const all = new Set<string>()
  for (const floor of [1, 2] as const) {
    get().setStairState(floor, false)
    get().travel('studio')
    const display = get().wall.order.map(id => works.find(item => item.id === id)!)
    const [a, b, c, d] = display.map(work => work.course)
    expect(a).toBeTruthy()
    expect(a).toBe(b)
    expect(c).toBe(d)
    expect(a).not.toBe(c)
    all.add(a).add(c)
    expect(display.some(work => work.process?.length)).toBe(true)
    expect(display.some(work => !work.process?.length)).toBe(true)
    for (const work of display) {
      expect(work.major && work.description).toBeTruthy()
      for (const stage of work.process ?? []) {
        expect(stage.image && stage.note && stage.alt).toBeTruthy()
        expect(stage.image).not.toBe(work.original)
      }
    }
    get().travel('hall')
  }
  expect(all.size).toBe(4)
})

test('误触退出、过期加载和重复通知都不会多记，整次参观保留展位', () => {
  get().travel('studio')
  const order = [...get().wall.order]
  expect(get().seen?.size).toBe(0)
  get().openWork(studioSlots[0].id)
  get().markSeen(order[0])
  get().closeWork()
  get().markSeen(order[0])
  get().finishReturn()
  expect(get().seen.size).toBe(0)
  get().openWork(studioSlots[1].id)
  get().startReading()
  get().markSeen(order[0])
  expect(get().seen.size).toBe(0)
  get().markSeen(order[1])
  get().markSeen(order[1])
  get().closeWork()
  get().finishReturn()
  expect([...get().seen]).toEqual([order[1]])
  expect(get().wall.order).toEqual(order)
  get().travel('hall')
  get().travel('studio')
  expect(get().wall.order).toEqual(order)
  get().resetSeen()
  expect(get().seen.size).toBe(0)
  expect(get().wall.order).toEqual(order)
})
