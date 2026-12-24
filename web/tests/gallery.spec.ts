import { expect, test, type Page } from '@playwright/test'

const frames = (page: Page) => page.getByRole('button', { name: /^查看作品/ })
const back = (page: Page) => page.getByRole('button', { name: '返回展墙' })
const stage = (page: Page) => page.getByLabel('作品原图', { exact: true })
const picture = (page: Page) => page.getByRole('dialog').getByRole('img')

async function state(page: Page) {
  return page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/src/world/visit.ts')!.name
    const { useVisit } = await import(url) as typeof import('../src/world/visit')
    const { pose, room, floor, saved, hallSaved, wall, passage } = useVisit.getState()
    return { pose: { ...pose }, room, floor, saved, hallSaved, wall, passage }
  })
}
async function arrived(page: Page, label: string) {
  await expect(page.locator('.place')).toHaveText(label)
  await expect.poll(async () => (await state(page)).passage, { intervals: [50] }).toBeNull()
}
async function enter(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '进入学院', exact: true }).click()
  await arrived(page, '一楼大厅')
  await page.getByRole('button', { name: '进入 101 教室' }).click()
  await arrived(page, '101 教室')
  await expect(frames(page)).toHaveCount(4)
}
async function reading(page: Page) {
  await expect(page.getByRole('dialog')).toHaveAttribute('data-phase', 'reading')
  await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1')
  await expect(stage(page)).toBeVisible()
  await expect(back(page)).toBeEnabled()
  await expect(picture(page)).toBeVisible()
}
async function returned(page: Page) {
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '返回一楼' })).toBeVisible()
  await expect(frames(page)).toHaveCount(4)
}

test('四个独立展位逐一打开，同一画布返回，图片和标题对应', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await enter(page)
  const canvas = await page.locator('canvas').elementHandle()
  const titles = new Set()
  for (let i = 0; i < 4; i++) {
    const button = frames(page).nth(i)
    const name = await button.getAttribute('aria-label')
    await button.click()
    await reading(page)
    const title = await page.getByRole('dialog').getByRole('heading').innerText()
    titles.add(title)
    expect(name).toContain(title)
    await expect(page.getByRole('button', { name: '返回一楼' })).toHaveCount(0)
    await back(page).click()
    await returned(page)
  }
  expect(titles.size).toBe(4)
  expect(await canvas!.evaluate(el => el === document.querySelector('canvas'))).toBe(true)
  expect(errors).toEqual([])
})

test('斜角看图、滚轮缩放与拖动后 Esc 同位返回，仍能退回学院', async ({ page }) => {
  await enter(page)
  await page.keyboard.down('d')
  await page.waitForTimeout(280)
  await page.keyboard.up('d')
  await page.mouse.move(190, 510)
  await page.mouse.down()
  await page.mouse.move(142, 485, { steps: 4 })
  await page.mouse.up()
  await page.mouse.wheel(0, -130)
  await page.waitForTimeout(680)
  const before = await state(page)
  const slot = frames(page).nth(1)
  const box = (await slot.boundingBox())!
  await slot.click()
  await reading(page)
  await page.keyboard.press('e')
  await page.keyboard.press('r')
  await page.keyboard.down('w')
  const original = (await picture(page).boundingBox())!
  await stage(page).hover()
  await page.mouse.wheel(0, -800)
  await expect.poll(async () => (await picture(page).boundingBox())!.height).toBeGreaterThan(original.height * 1.5)
  const large = (await picture(page).boundingBox())!
  await page.mouse.down()
  await page.mouse.move(646, 490, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await picture(page).boundingBox())!.y).toBeGreaterThan(large.y + 30)
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  await returned(page)
  expect(await state(page)).toEqual(before)
  const restored = (await slot.boundingBox())!
  for (const key of ['x','y','width','height'] as const) expect(Math.abs(restored[key] - box[key])).toBeLessThan(2)
  await page.keyboard.press('e')
  await arrived(page, '一楼大厅')
  expect((await state(page)).pose).toEqual(before.hallSaved)
  await page.getByRole('button', { name: '走出学院' }).click()
  await arrived(page, '学院入口')
  expect((await state(page)).pose).toEqual(before.saved)
})

test('键盘聚焦、双击、适应窗口和缩放按钮保持边界', async ({ page }) => {
  await enter(page)
  const slot = frames(page).nth(0)
  await slot.focus()
  await page.keyboard.press('Enter')
  await reading(page)
  await stage(page).dblclick()
  await expect(page.getByText('250%', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '适应窗口' }).click()
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  const plus = page.getByRole('button', { name: '放大', exact: true })
  for (let i = 0; i < 12 && await plus.isEnabled(); i++) await plus.click()
  await expect(page.getByText('500%', { exact: true })).toBeVisible()
  await expect(plus).toBeDisabled()
  await page.getByRole('button', { name: '缩小', exact: true }).click()
  await expect(plus).toBeEnabled()
  await back(page).click()
  await returned(page)
  await expect(slot).toBeFocused()
})

test('轻点画框时的微小手抖不会改变第三人称的视角', async ({ page }) => {
  await enter(page)
  const before = await state(page)
  const box = (await frames(page).nth(1).boundingBox())!
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 4, y + 2)
  await page.mouse.up()
  await reading(page)
  await back(page).click()
  await returned(page)
  expect(await state(page)).toEqual(before)
})

test('画框起手拖动只转动镜头，推进中按 Esc 可以中止', async ({ page }) => {
  await enter(page)
  const slot = frames(page).nth(1)
  const initial = await state(page)
  await slot.hover()
  const rect = (await slot.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width / 2 + 64, rect.y + rect.height / 2, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect((await state(page)).pose.yaw).not.toBe(initial.pose.yaw)
  await slot.click()
  await page.keyboard.press('Escape')
  await returned(page)
  expect(await page.evaluate(() => localStorage.getItem('dia:demo:seen:v1'))).toBeNull()
  await slot.click()
  await reading(page)
})

test('触屏双指缩放和横竖屏切换，减少动态时仍能返回', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  await enter(page)
  const before = await state(page)
  await frames(page).first().tap()
  await reading(page)
  const cdp = await page.context().newCDPSession(page)
  const fingers = (d: number) => [{ x: 195-d, y: 422, id: 0 }, { x: 195+d, y: 422, id: 1 }]
  const first = (await picture(page).boundingBox())!
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(35) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(94) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(async () => (await picture(page).boundingBox())!.width).toBeGreaterThan(first.width * 1.5)
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  await back(page).tap()
  await returned(page)
  expect(await state(page)).toEqual(before)
  await page.close()
})

test('转屏后直接飞回新视口对应的位置，恢复跟随时没有二次跳动', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enter(page)
  await frames(page).first().click()
  await reading(page)
  await page.setViewportSize({ width: 844, height: 390 })
  await expect.poll(async () => (await stage(page).boundingBox())!.width).toBeGreaterThan(700)
  const drift = await page.evaluate(async () => {
    const target = document.querySelector('.work-target')!
    function center() {
      const box = target.getBoundingClientRect()
      return box.x + box.width / 2
    }
    document.querySelector<HTMLButtonElement>('.back-wall')!.click()
    while (document.querySelector('#work-reader')) await new Promise(requestAnimationFrame)
    const atReturn = center()
    for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
    return Math.abs(atReturn - center())
  })
  expect(drift).toBeLessThan(4)
  await returned(page)
})

test('原图加载失败保留预览，重试后完整显示本地高清横图', async ({ page }) => {
  await enter(page)
  let first = true
  // Use a synthetic 3:2 PNG so the test never needs the local architecture render.
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 3840
    canvas.height = 2560
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#406e61'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.route('**/fixture.png', route => {
    if (!first) return route.fulfill({ contentType: 'image/png', body: Buffer.from(png, 'base64') })
    first = false
    return route.abort()
  })
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/src/gallery/works.ts')!.name
    const { works } = await import(url)
    works.find((work: { id: string }) => work.id === 'dawn')!.original = '/fixture.png'
  })
  await page.getByRole('button', { name: '查看作品《初阳》' }).click()
  await reading(page)
  await expect(page.getByText('原图未加载', { exact: false })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('dia:demo:seen:v1'))).toBeNull()
  await expect.poll(async () => picture(page).evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(360)
  await page.getByRole('button', { name: '重试' }).click()
  await expect.poll(async () => picture(page).evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(3840)
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('dia:demo:seen:v1') ?? '[]'))).toEqual(['dawn'])
  await expect.poll(async () => {
    const b = (await picture(page).boundingBox())!
    return b.width / b.height
  }).toBeCloseTo(1.5, 2)
  const b = (await picture(page).boundingBox())!
  expect(b.x).toBeGreaterThanOrEqual(0)
  expect(b.y).toBeGreaterThanOrEqual(0)
  expect(b.x + b.width).toBeLessThanOrEqual(1280)
  expect(b.y + b.height).toBeLessThanOrEqual(800)
  await expect(picture(page)).toHaveCSS('filter', 'none')
})

async function boardTilt(page: Page) {
  return stage(page).locator('.art-board').evaluate(face => {
    const transform = getComputedStyle(face).transform
    const matrix = new DOMMatrix(transform === 'none' ? undefined : transform)
    return [matrix.m13, matrix.m23]
  })
}

test('青庭画板斜拖可双向倾转，松手回正，放大后只平移', async ({ page }) => {
  await enter(page)
  await page.getByRole('button', { name: /青庭/ }).click()
  await reading(page)
  const original = (await picture(page).boundingBox())!
  const x = original.x + original.width / 2, y = original.y + original.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 95, y - 65, { steps: 3 })
  await expect.poll(async () => Math.min(...(await boardTilt(page)).map(Math.abs))).toBeGreaterThan(0.001)
  const [a, b] = await boardTilt(page)
  await page.mouse.move(x + 95, y + 65, { steps: 5 })
  await expect.poll(async () => {
    const [c, d] = await boardTilt(page)
    return a * c < 0 && b * d < 0
  }).toBe(true)
  // A snap to the identity matrix alone would also satisfy the position checks.
  const motion = await stage(page).locator('.art-board').evaluateHandle(el => {
    const result = { duration: 0 }
    el.addEventListener('transitionend', e => {
      const event = e as TransitionEvent
      if (event.propertyName === 'transform') result.duration = event.elapsedTime
    })
    return result
  })
  await page.mouse.up()
  await page.mouse.click(x + 95, y + 65)
  await expect.poll(() => boardTilt(page)).toEqual([0, 0])
  await expect.poll(() => motion.evaluate(m => m.duration)).toBeGreaterThan(0.1)
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  const restored = (await picture(page).boundingBox())!
  for (const key of ['x','y','width','height'] as const) expect(Math.abs(restored[key] - original[key])).toBeLessThan(1)

  await page.getByRole('button', { name: '放大', exact: true }).click()
  const large = (await picture(page).boundingBox())!
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y + 70, { steps: 3 })
  await expect.poll(async () => (await picture(page).boundingBox())!.y - large.y).toBeGreaterThan(30)
  expect(await boardTilt(page)).toEqual([0, 0])
  await page.mouse.up()
})

test('转动画板途中退出，返回原展位且下次打开保持正面', async ({ page }) => {
  await enter(page)
  const before = await state(page)
  const slot = frames(page).nth(1)
  await slot.click()
  await reading(page)
  await stage(page).hover()
  await page.mouse.down()
  await page.mouse.move(875, 355, { steps: 4 })
  await expect.poll(async () => Math.abs((await boardTilt(page))[0])).toBeGreaterThan(0.1)
  await page.keyboard.press('Escape')
  await returned(page)
  await page.mouse.up()
  expect(await state(page)).toEqual(before)
  await slot.click()
  await reading(page)
  expect(await boardTilt(page)).toEqual([0, 0])
})
