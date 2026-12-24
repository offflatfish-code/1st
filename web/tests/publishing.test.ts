import { beforeEach, expect, test } from 'vitest'
import { useVisit } from '../src/world/visit'
import { studioSlots } from '../src/world/rooms'
import { courses, hasNewWorks, type Course } from '../src/gallery/exhibition'
import { imageSize, validateFile } from '../src/gallery/imageImport'
import { mountWork, releaseWork, type LocalRecord } from '../src/gallery/localWorks'

const get = useVisit.getState

function sample(course: Course, id = course as string) {
  const blob = new Blob(['local'], { type: 'image/png' })
  const record: LocalRecord = {
    course, id: 'local:' + id, title: '纸与光', major: '产品设计', description: '用纸折出光的轮廓。',
    image: { width: 1560, height: 920, preview: blob, original: blob },
    process: { image: blob, note: '第一次试验' },
  }
  return mountWork(record)
}

beforeEach(() => {
  useVisit.setState(useVisit.getInitialState(), true)
  get().travel('hall')
  return () => {
    for (const item of Object.values(get().catalogue.local)) releaseWork(item)
  }
})

test('缩略图保留横竖比例，小图不放大，拒绝损坏和超限的图片', () => {
  expect(imageSize(2400, 1600)).toEqual({ width: 768, height: 512 })
  expect(imageSize(1600, 2400)).toEqual({ width: 512, height: 768 })
  expect(imageSize(150, 150)).toEqual({ width: 150, height: 150 })
  expect(() => imageSize(0, 240)).toThrow()
  expect(() => imageSize(20000, 16000)).toThrow()
  expect(() => validateFile({ type: 'image/svg+xml', size: 256 })).toThrow()
  expect(() => validateFile({ type: 'image/png', size: 0 })).toThrow()
  expect(() => validateFile({ type: 'image/jpeg', size: 21 * 1024 ** 2 })).toThrow()
  expect(() => validateFile({ type: 'image/webp', size: 42 })).not.toThrow()
})

test('本机作品保留原图、独立预览和过程图，卸下后各资源均释放', async () => {
  const work = sample('form')
  const urls = [work.preview, work.original, work.process![0].image]
  expect(new Set(urls).size).toBe(3)
  expect(work.process![0].note).toBe('第一次试验')
  expect(await (await fetch(work.original)).text()).toBe('local')
  releaseWork(work)
  for (const url of urls) await expect(fetch(url)).rejects.toThrow()
})

for (const floor of [1, 2] as const) {
  test(floor + ' 楼每门课只换一格，保留工作台、浏览位置和另一间教室的提醒', () => {
    get().setStairState(floor, false)
    get().travel('studio')
    const initial = [...get().wall.order]
    const pose = { ...get().pose }
    const pinned = floor === 1 ? 'courtyard' : 'passage'
    const list = (Object.keys(courses) as Course[]).filter(c => courses[c].room === floor * 100 + 1)
    for (const course of list) {
      const old = get().wall.order
      const work = sample(course)
      get().changeLocal(course, work)
      const { catalogue, wall, visits, seen } = get()
      expect(wall.order.filter((id, i) => id !== old[i])).toEqual([work.id])
      expect(wall.order).toContain(pinned)
      expect(catalogue.items).toHaveLength(8)
      expect(hasNewWorks(floor, visits, catalogue.items)).toBe(false)
      expect(hasNewWorks(floor === 1 ? 2 : 1, visits, catalogue.items)).toBe(true)
      expect(seen.size).toBe(0)
      get().openWork(studioSlots[wall.order.indexOf(work.id)].id)
      expect(get().viewing?.work).toBe(work)
      get().closeWork()
      get().finishReturn()
      expect(get().wall.order).toEqual(wall.order)
      expect(get().pose).toEqual(pose)
    }
    get().travel('hall')
    get().travel('studio')
    expect(get().wall.order).toContain('local:' + list[0])
    for (const c of list) get().changeLocal(c, undefined)
    expect(get().wall.order).toEqual(initial)
    expect(hasNewWorks(floor, get().visits, get().catalogue.items)).toBe(false)
  })
}

test('刷新时按实际未看的本机作品排位，随后其他页面换图仍在原格', () => {
  const initial = get().wall.order
  const course = get().catalogue.byId.get(initial[3])!.course
  const fresh = sample(course)
  useVisit.setState({ seen: new Set(initial) })
  get().restoreLocal({ [course]: fresh })
  get().travel('studio')
  const order = get().wall.order
  expect(order[0]).toBe(fresh.id)
  const another = sample(course, 'another')
  get().restoreLocal({ [course]: another })
  expect(get().wall.order).toEqual([another.id, ...order.slice(1)])
  get().changeLocal(course)
  expect(get().wall.order.slice(1)).toEqual(order.slice(1))
})

test('挂画期间不能进门或看图，结束后保留原位、未看状态和已熄灭的门灯', () => {
  get().travel('studio')
  const pose = { ...get().pose }
  const item = sample('colour')
  get().changeLocal('colour', item, true)
  expect(get().hanging?.id).toBe(item.id)
  get().openWork(studioSlots[0].id)
  get().beginPassage('hall')
  expect(get().viewing).toBeNull()
  expect(get().passage).toBeNull()
  get().finishHanging()
  expect(get().hanging).toBeNull()
  expect(get().pose).toEqual(pose)
  expect(get().seen.has(item.id)).toBe(false)
  expect(hasNewWorks(1, get().visits, get().catalogue.items)).toBe(false)
  get().openWork(studioSlots[get().wall.order.indexOf(item.id)].id)
  expect(get().viewing?.work.id).toBe(item.id)
})

test('二楼换成品时重播，改介绍、撤下或恢复已保存作品不会触发挂画', () => {
  const item = sample('form')
  get().restoreLocal({ form: item })
  get().setStairState(2, false)
  get().travel('studio')
  expect(get().hanging).toBeNull()
  const edited = sample('form')
  edited.title = '另一标题'
  get().changeLocal('form', edited, true)
  expect(get().hanging).toBeNull()
  const replacement = sample('form', 'new')
  get().changeLocal('form', replacement, true)
  expect(get().hanging?.id).toBe(replacement.id)
  get().finishHanging()
  get().changeLocal('form', undefined, true)
  expect(get().hanging).toBeNull()
})

test('重置浏览保留本机作品，换图不继承旧图已看标记', () => {
  get().travel('studio')
  const first = sample('composition', 'one')
  get().changeLocal('composition', first)
  const index = get().wall.order.indexOf(first.id)
  get().openWork(studioSlots[index].id)
  get().startReading()
  get().markSeen(first.id)
  get().closeWork()
  get().finishReturn()
  expect(get().seen.has(first.id)).toBe(true)
  const replacement = sample('composition', 'two')
  get().changeLocal('composition', replacement)
  expect(get().wall.order[index]).toBe(replacement.id)
  expect(get().seen.has(replacement.id)).toBe(false)
  get().resetSeen()
  expect(get().catalogue.local.composition).toBe(replacement)
  expect(hasNewWorks(1, get().visits, get().catalogue.items)).toBe(true)
})
