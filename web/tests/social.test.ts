import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { conversation, letters, makePost, textLimit, type Message } from '../src/social/interaction'
import { visitors, demoMail, samples } from '../src/social/demo'
import { createSocial } from '../src/social/socialStore'
import { useVisit } from '../src/world/visit'
import { works } from '../src/gallery/works'

const study = works.find(work => work.id === 'courtyard')!
const mine = { ...study, id: 'local:1', title: '窗影' }
const root = makePost(study.id, '为什么用暖黄色？')!
const reply = makePost(study.id, '  我也想知道  ', root)!
const other = makePost('passage', '风从哪里来？')!

beforeEach(() => {
  const initial = useVisit.getInitialState()
  useVisit.setState({ ...initial, pose: { ...initial.pose }, input: { x: 0, z: 0 } }, true)
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  })
})
afterEach(() => vi.unstubAllGlobals())

test('空白、过长和跨作品回复不可发送，文本保留换行并去除首尾空格', () => {
  expect(makePost(study.id, '  \n  ')).toBeNull()
  expect(makePost(study.id, '日'.repeat(textLimit + 1))).toBeNull()
  expect(makePost(study.id, '问题', other)).toBeNull()
  expect(reply.text).toBe('我也想知道')
  expect(makePost(study.id, '一\n二')?.text).toBe('一\n二')
})

test('多次回复按原话题归组，其他作品、隐藏的示例和被换掉的作品不串帖', () => {
  const nested = makePost(study.id, '同问', reply)!
  const messages = [root, other, reply, nested]
  expect(conversation(messages, study.id, false)).toEqual([{ root, replies: [reply, nested] }])
  const question = samples(study)[0]
  const local = makePost(study.id, '我保留的回答', question)!
  const mixed = [...samples(study), local]
  expect(conversation(mixed, study.id, false)).toEqual([{ root: local, replies: [] }])
  expect(conversation(mixed, study.id, true)[0].replies).toContain(local)
  expect(conversation(mixed, 'local:2', true)).toHaveLength(0)
})

test('主动挥手只对正在看作品的访客开放，访客不透露姓名', () => {
  expect(visitors.some(v => v.present)).toBe(true)
  expect(visitors.some(v => !v.present)).toBe(true)
  for (const v of visitors) expect(v).not.toHaveProperty('name')
})

test('自有作品只收一次示例提问，改名不重复，新编号重新收信，单纯参观不触发回复', () => {
  const initial = demoMail(mine, true, [])!
  expect(initial.mail).toBe('unread')
  expect(initial.replyTo).toBeUndefined()
  expect(demoMail({ ...mine, title: '新标题' }, true, [initial])).toBeNull()
  expect(demoMail({ ...mine, id: 'local:2' }, true, [initial])?.workId).toBe('local:2')
  expect(demoMail(study, false, [other])).toBeNull()
  const response = demoMail(study, false, [root])!
  expect(response.replyTo).toBe(root.id)
  expect(demoMail(study, false, [root, response])).toBeNull()
})

test('本机回复、开关和已读持久化，重演不复制来信，关闭演示不会补发', () => {
  const store = createSocial()
  store.getState().post(study, '这幅画从哪里看起？')
  expect(letters(store.getState())).toHaveLength(1)
  const fresh = createSocial().getState()
  const item = letters(fresh)[0]
  expect(item.replyTo).toBe(fresh.messages[0].id)
  fresh.markRead(item.id)
  const after = createSocial()
  expect(letters(after.getState())[0].mail).toBe('read')
  after.getState().replay()
  expect(letters(after.getState()).map(letter => letter.mail)).toEqual(['unread'])
  after.getState().toggleDemo()
  const off = createSocial()
  expect(off.getState().demo).toBe(false)
  expect(letters(off.getState())).toEqual([])
  off.getState().post(study, '只留在本机')
  off.getState().visitOwn(mine)
  off.getState().toggleDemo()
  expect(letters(off.getState())).toHaveLength(1)
  expect(off.getState().messages.filter(m => m.author === 'me')).toHaveLength(2)
})

test('本地存储不可用、存档损坏或写入超额时本次仍能留言', () => {
  for (const raw of ['{', '{"demo":true,"messages":[null]}', null]) {
    vi.stubGlobal('localStorage', {
      getItem: () => { if (raw === null) throw Error(); return raw },
      setItem: () => { throw Error() },
    })
    const store = createSocial()
    store.getState().post(study, '仍然可用')
    expect(store.getState().messages.some((m: Message) => m.text === '仍然可用')).toBe(true)
    expect(store.getState().unsaved).toBe(true)
  }
})

test('手机浏览器没有 randomUUID 时，发言、收信和自有作品回展墙仍可用', () => {
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
  const store = createSocial()
  const post = store.getState().post(study, '想了解配色。')
  store.getState().visitOwn(mine)
  const messages = store.getState().messages
  expect(messages).toHaveLength(3)
  expect(new Set(messages.map(m => m.id)).size).toBe(3)
  expect(messages[1].replyTo).toBe(post?.id)
  expect(letters(store.getState())[0].workId).toBe(mine.id)
})

test('从一楼读二楼的信只打开对应作品，返回保留原姿态、墙序、教室暖光记录', () => {
  const get = useVisit.getState
  get().travel('hall')
  const { visits, wall, pose, tracking } = get()
  const snapshot = { ...pose, yaw: -0.47, zoom: 1.29 }
  Object.assign(pose, snapshot)
  expect(get().openLetter('unavailable', 'x')).toBe(false)
  expect(get().openLetter('passage', 'letter')).toBe(true)
  expect(get().viewing).toMatchObject({ phase: 'reading', letterId: 'letter', work: { id: 'passage' } })
  expect(get().seen.has('passage')).toBe(false)
  get().markSeen('passage')
  get().travel('studio')
  get().closeWork()
  expect(get()).toMatchObject({ room: 'hall', floor: 1, viewing: null, pose: snapshot })
  expect(get().seen.has('passage')).toBe(true)
  expect(get().wall).toEqual(wall)
  expect(get().tracking).toBe(tracking)
  expect(get().visits).toBe(visits)
  get().beginPassage('studio')
  expect(get().openLetter('passage', 'letter')).toBe(false)
})
