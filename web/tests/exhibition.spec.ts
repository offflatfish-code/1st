import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const door = (page: Page) => button(page, '进入 101 教室')
const art = (page: Page, name: string) => button(page, '查看作品《' + name + '》')
const reader = (page: Page) => page.locator('#work-reader[data-phase="reading"]')
const processButton = (page: Page) => button(page, '查看工作台')
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('dia:demo:seen:v1') ?? '[]'))
const order = (page: Page) => page.locator('.work-target').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label')))

async function enter(page: Page) {
  await page.goto('/')
  await button(page, '进入学院').click()
  await door(page).click()
  await expect(page.locator('.work-target')).toHaveCount(4)
}

async function read(page: Page, title: string) {
  await art(page, title).click()
  await expect(reader(page).getByRole('heading', { name: title, exact: true })).toBeVisible()
  await expect(reader(page).getByRole('status', { name: '缩放比例' })).toHaveText('100%')
}

test('进门即撤教室提示，不代替看图，刷新保留，重置只影响示例浏览记录', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, '进入学院').click()
  await expect(door(page)).toHaveAccessibleDescription('有新作')
  await expect(door(page).getByText('新作')).toBeVisible()
  await door(page).click()
  await expect(page.getByText('平面构成', { exact: true })).toBeVisible()
  await expect(page.getByText('色彩表达', { exact: true })).toBeVisible()
  const original = await order(page)
  await expect(art(page, '青庭')).toHaveAccessibleDescription('平面构成，未看')
  await button(page, '返回一楼').click()
  await expect(door(page)).toHaveAccessibleDescription('暂无新作')
  await expect(door(page).getByText('新作')).toHaveCount(0)
  expect(await stored(page)).toEqual([])
  const titles = ['初阳', '晚潮', '青庭', '午后']
  for (const [index, title] of titles.entries()) {
    await door(page).click()
    await read(page, title)
    await expect.poll(async () => (await stored(page)).length).toBe(index + 1)
    if (title === '初阳') await expect(processButton(page)).toHaveCount(0)
    await button(page, '返回展墙').click()
    await expect(art(page, title)).toBeVisible()
    expect(await order(page)).toEqual(original)
    await button(page, '返回一楼').click()
    await expect(door(page)).toHaveAccessibleDescription('暂无新作')
  }
  await page.reload()
  await button(page, '进入学院').click()
  await expect(door(page)).toHaveAccessibleDescription('暂无新作')
  await expect(door(page).getByText('新作')).toHaveCount(0)
  await page.evaluate(() => localStorage.setItem('unrelated', 'keep'))
  await button(page, '操作说明').click()
  await button(page, '重置示例浏览记录').click()
  await expect(page.getByText('已重置示例浏览记录')).toBeVisible()
  await button(page, '关闭说明').click()
  await expect(door(page)).toHaveAccessibleDescription('有新作')
  await expect(door(page).getByText('新作')).toBeVisible()
  expect(await stored(page)).toEqual([])
  expect(await page.evaluate(() => localStorage.getItem('unrelated'))).toBe('keep')
})

test('在 101 挂作品不再提示自己，重置浏览可重新循光进入并看同一张本机作品', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page)
  await button(page, '挂作品').click()
  const data = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1])
  await page.getByLabel('成品图', { exact: true }).setInputFiles({
    name: 'sheet.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64'),
  })
  await page.getByLabel('作品标题', { exact: true }).fill('空白练习')
  await page.getByLabel('作者专业', { exact: true }).fill('工业设计')
  await page.getByLabel('一句话介绍', { exact: true }).fill('留空。')
  await button(page, '挂上展墙').click()
  await expect(art(page, '空白练习')).toHaveAccessibleDescription('平面构成，未看')
  await button(page, '返回一楼').click()
  await expect(door(page)).toHaveAccessibleDescription('暂无新作')
  await page.reload()
  await button(page, '进入学院').click()
  await expect(door(page)).toHaveAccessibleDescription('暂无新作')
  await button(page, '操作说明').click()
  await button(page, '重置示例浏览记录').click()
  await button(page, '关闭说明').click()
  await expect(door(page).getByText('新作')).toBeVisible()
  await door(page).click()
  await read(page, '空白练习')
  await button(page, '返回展墙').click()
  await button(page, '返回一楼').click()
  await expect(door(page)).toHaveAccessibleDescription('暂无新作')
})

test('青庭放大平移后看三份过程稿，逐层退出仍是原倍率、原位置和原展位', async ({ page }) => {
  await enter(page)
  const frame = art(page, '青庭')
  const before = (await frame.boundingBox())!
  const pose = () => page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/src/world/visit.ts')!.name
    const { useVisit } = await import(url) as typeof import('../src/world/visit')
    const { room, floor, pose, wall } = useVisit.getState()
    return { room, floor, pose, wall }
  })
  const origin = await pose()
  const slots = await order(page)
  await read(page, '青庭')
  await expect(reader(page)).toContainText('平面构成')
  await expect(reader(page)).toContainText('环境设计')
  await page.getByLabel('作品原图', { exact: true }).dblclick()
  await expect(reader(page).locator('output')).toHaveText('250%')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  const picture = reader(page).getByRole('img')
  const detail = await picture.boundingBox()
  await processButton(page).click()
  const back = button(page, '返回成品')
  await expect(back).toBeFocused()
  await expect(button(page, '放大')).toHaveCount(0)
  const sheet = reader(page).locator('figure img')
  await expect(sheet).toHaveAttribute('alt', /草图/)
  await page.keyboard.press('ArrowRight')
  await expect(sheet).toHaveAttribute('alt', /试色/)
  await page.keyboard.press('ArrowRight')
  await expect(sheet).toHaveAttribute('alt', /调整/)
  await page.keyboard.press('Escape')
  await expect(processButton(page)).toBeFocused()
  await expect(reader(page).locator('output')).toHaveText('250%')
  expect(await picture.boundingBox()).toEqual(detail)
  await processButton(page).click()
  await expect(sheet).toHaveAttribute('alt', /调整/)
  await back.click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(frame).toBeFocused()
  expect(await order(page)).toEqual(slots)
  expect(await pose()).toEqual(origin)
  // CSS projection can round the same transformed edge by a fraction of a pixel.
  const after = (await frame.boundingBox())!
  for (const key of ['x', 'y', 'width', 'height'] as const) expect(after[key]).toBeCloseTo(before[key], 2)
  await read(page, '初阳')
})

test('竖屏触摸打开工作台，点选过程稿后返回成品，缩放保持', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce',
  })
  await enter(page)
  const second = page.getByText('色彩表达', { exact: true })
  await expect(second).toBeVisible()
  await expect.poll(async () => {
    const label = (await second.boundingBox())!
    return label.x + label.width
  }, { timeout: 2000 }).toBeLessThanOrEqual(375)
  await art(page, '青庭').tap()
  await button(page, '放大').tap()
  await expect(reader(page).locator('output')).toHaveText('150%')
  await processButton(page).tap()
  await button(page, '试色').tap()
  await expect(reader(page).locator('figure img')).toHaveAttribute('alt', /试色/)
  await button(page, '下一张过程稿').tap()
  await expect(reader(page).locator('figure img')).toHaveAttribute('alt', /调整/)
  await button(page, '返回成品').tap()
  await expect(reader(page).locator('output')).toHaveText('150%')
  await button(page, '返回展墙').tap()
  await expect(art(page, '青庭')).toBeVisible()
  await page.close()
})

test('翻过程稿期间转为横屏，回到成品仍保持原倍率', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page)
  await read(page, '青庭')
  await button(page, '放大').click()
  await processButton(page).click()
  await page.setViewportSize({ width: 844, height: 390 })
  await button(page, '下一张过程稿').click()
  await expect(reader(page).locator('figure img')).toHaveAttribute('alt', /试色/)
  await button(page, '返回成品').click()
  await expect(reader(page).locator('output')).toHaveText('150%', { timeout: 2000 })
  await button(page, '返回展墙').click()
  await expect(art(page, '青庭')).toBeFocused()
})

test('同一张图片兼作预览和原图时，进入阅读仍然记为已看', async ({ page }) => {
  await enter(page)
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/src/gallery/works.ts')!.name
    const { works } = await import(url) as typeof import('../src/gallery/works')
    const work = works.find(item => item.id === 'dawn')!
    work.original = work.preview
  })
  await read(page, '初阳')
  await expect.poll(() => stored(page), { timeout: 2000 }).toEqual(['dawn'])
})

test('先看工作台时才加载好的成品，返回成品后才记为已看', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page)
  let release!: () => void
  const delay = new Promise<void>(resolve => { release = resolve })
  await page.route('**/slow.svg', async route => {
    await delay
    await route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="810" height="1080"><rect width="810" height="1080"/></svg>',
    })
  })
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/src/gallery/works.ts')!.name
    const { works } = await import(url) as typeof import('../src/gallery/works')
    works.find(item => item.id === 'courtyard')!.original = '/slow.svg'
  })
  await read(page, '青庭')
  await processButton(page).click()
  const picture = reader(page).locator('.reader-stage img')
  await expect(picture).toBeHidden()
  release()
  await expect.poll(() => picture.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(810)
  await button(page, '下一张过程稿').click()
  expect(await stored(page)).toEqual([])
  await button(page, '返回成品').click()
  await expect(picture).toBeVisible()
  await expect.poll(() => stored(page)).toEqual(['courtyard'])
})

test('两个标签页同步入室、看图和重置，展位保持不变', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, '进入学院').click()
  await expect(door(page).getByText('新作')).toBeVisible()
  const other = await context.newPage()
  await other.emulateMedia({ reducedMotion: 'reduce' })
  await enter(other)
  await expect(door(page)).toHaveAccessibleDescription('暂无新作')
  await expect(door(page).getByText('新作')).toHaveCount(0)
  await door(page).click()
  await expect(art(page, '青庭')).toHaveAccessibleDescription('平面构成，未看')
  const original = await order(other)
  await read(page, '青庭')
  await button(page, '返回展墙').click()
  await expect(art(other, '青庭')).toHaveAccessibleDescription('平面构成，已看', { timeout: 3000 })
  expect(await order(other)).toEqual(original)
  await read(other, '初阳')
  await expect.poll(() => stored(page)).toEqual(['courtyard', 'dawn'])
  await button(page, '操作说明').click()
  await button(page, '重置示例浏览记录').click()
  await button(other, '返回展墙').click()
  await expect(art(other, '初阳')).toHaveAccessibleDescription('平面构成，未看')
  await button(other, '返回一楼').click()
  await expect(door(other).getByText('新作')).toBeVisible()
  await other.close()
})

test('禁用本地存储后，仍能在当前页面看展并重置', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError') } })
  })
  await enter(page)
  await button(page, '返回一楼').tap()
  await expect(door(page)).toHaveAccessibleDescription('暂无新作')
  await door(page).tap()
  await read(page, '青庭')
  await button(page, '返回展墙').click()
  await expect(art(page, '青庭')).toHaveAccessibleDescription('平面构成，已看')
  await button(page, '操作说明').tap()
  const reset = button(page, '重置示例浏览记录')
  await expect(reset).toBeInViewport({ ratio: 1, timeout: 2000 })
  await reset.tap()
  await expect(page.getByText('本次浏览已重置，浏览器未能保存')).toBeVisible()
  await button(page, '关闭说明').tap()
  await expect(art(page, '青庭')).toHaveAccessibleDescription('平面构成，未看')
  await page.close()
})

test('进过 101 不影响 201，二楼单张过程稿可重试，返回后不再提示新作', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, '进入学院').click()
  await door(page).click()
  await button(page, '返回一楼').click()
  await expect(door(page)).toHaveAccessibleDescription('暂无新作')
  await expect(door(page).getByText('新作')).toHaveCount(0)
  await page.reload()
  await button(page, '进入学院').click()
  await expect(door(page)).toHaveAccessibleDescription('暂无新作')
  expect(await stored(page)).toEqual([])
  // The stairs walkthrough covers the physical climb. Start on its landing here.
  await page.evaluate(async () => {
    const url = (path: string) => performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === path)!.name
    const { useVisit } = await import(url('/src/world/visit.ts')) as typeof import('../src/world/visit')
    const { works } = await import(url('/src/gallery/works.ts')) as typeof import('../src/gallery/works')
    works.find(item => item.id === 'passage')!.process![0].image = '/draft.svg'
    useVisit.getState().setStairState(2, false)
  })
  let available = false
  await page.route('**/draft.svg', route => available ? route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"/>',
  }) : route.abort())
  await expect(button(page, '进入 201 教室').getByText('新作')).toBeVisible()
  await button(page, '进入 201 教室').click()
  await expect(page.getByText('立体构成', { exact: true })).toBeVisible()
  await expect(page.getByText('材料实验', { exact: true })).toBeVisible()
  await read(page, '风廊')
  await processButton(page).click()
  await expect(page.getByText('过程稿未加载')).toBeVisible()
  await expect(button(page, '下一张过程稿')).toHaveCount(0)
  available = true
  await button(page, '重试').click()
  await expect.poll(() => reader(page).locator('figure img').evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(200)
  await button(page, '返回成品').click()
  await button(page, '返回展墙').click()
  await button(page, '返回二楼').click()
  await expect(button(page, '进入 201 教室')).toHaveAccessibleDescription('暂无新作')
  await expect(button(page, '进入 201 教室').getByText('新作')).toHaveCount(0)
  expect(await stored(page)).toEqual(['passage'])
})
