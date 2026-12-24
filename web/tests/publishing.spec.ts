import { expect, test, type Page } from '@playwright/test'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const input = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const wall = (p: Page) => p.locator('.work-target').evaluateAll(els => els.map(el => el.getAttribute('aria-label')))
const work = (p: Page, title: string) => button(p, '查看作品《' + title + '》')

async function enter(p: Page) {
  await p.goto('/')
  await button(p, '进入学院').click()
  await button(p, '进入 101 教室').click()
  await expect(p.locator('.work-target')).toHaveCount(4)
}

// Test inputs never touch the user's disk.
async function picture(p: Page, width = 1280, height = 800) {
  const png = await p.evaluate(([w,h]) => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#316452'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#fffbeb'
    ctx.fillRect(0, 0, w * 0.32, h)
    return canvas.toDataURL().split(',')[1]
  }, [width, height])
  return { name: 'model.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }
}

async function fill(p: Page, title: string) {
  await input(p, '成品图').setInputFiles(await picture(p))
  await input(p, '作品标题').fill(title)
  await input(p, '作者专业').fill('环境设计')
  await input(p, '一句话介绍').fill('窗口的光落在纸上。')
}

test('成功发布播放三秒预存影片，展画跟手升起，结束后原位恢复且可看原图', async ({ page }) => {
  await enter(page)
  // Observe real draws on the room's one context, including before and after the screening.
  const draws = await page.locator('canvas').evaluateHandle(canvas => {
    const gl = (canvas as HTMLCanvasElement).getContext('webgl2')!
    const count = { value: 0 }
    const draw = gl.drawElements.bind(gl)
    gl.drawElements = (...args) => { count.value++; draw(...args) }
    return count
  })
  const drawCount = () => draws.evaluate(count => count.value)
  await expect.poll(drawCount).toBeGreaterThan(0)
  await page.mouse.move(690, 544)
  await page.mouse.down()
  await page.mouse.move(762, 509, { steps: 6 })
  await page.mouse.up()
  await page.mouse.wheel(0, -145)
  const pose = () => page.evaluate(async () => {
    const path = performance.getEntriesByType('resource').find(e => new URL(e.name).pathname === '/src/world/visit.ts')!.name
    const { useVisit } = await import(path) as typeof import('../src/world/visit')
    return { ...useVisit.getState().pose }
  })
  const start = await pose()
  await button(page, '挂作品').click()
  await fill(page, '窗景')
  await button(page, '挂上展墙').click()
  const movie = page.locator('dialog video')
  await expect(movie).toBeVisible({ timeout: 2800 })
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.08)
  const info = await movie.evaluate((v: HTMLVideoElement) =>
    ({ duration: v.duration, local: /^(data:video\/mp4|blob:)/.test(v.currentSrc), muted: v.muted }))
  expect(info.duration).toBeCloseTo(3, 1)
  expect(info.local && info.muted).toBe(true)
  const print = page.getByAltText('窗景', { exact: true })
  await expect(print).toBeVisible()
  const before = (await print.boundingBox())!
  const frozen = await drawCount()
  await page.keyboard.press('e')
  await page.keyboard.down('w')
  await page.mouse.wheel(0, 450)
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(1.65)
  await page.keyboard.up('w')
  expect(await drawCount()).toBe(frozen)
  expect((await print.boundingBox())!.y).toBeLessThan(before.y - 6)
  await expect(movie).toHaveCount(0, { timeout: 4000 })
  await expect.poll(drawCount).toBeGreaterThan(frozen)
  expect(await pose()).toEqual(start)
  await expect(work(page, '窗景')).toHaveAccessibleDescription('平面构成，未看')
  await button(page, '查看刚挂的作品').click()
  await expect(page.getByRole('heading', { name: '窗景' })).toBeVisible()
  await button(page, '返回展墙').click()
  await button(page, '返回一楼').click()
  await expect(button(page, '进入 101 教室')).toHaveAccessibleDescription('暂无新作')
})

test('换图复用同一段影片，支持跳过，修改文字不播放，媒体失败仍可看作品', async ({ page }) => {
  await enter(page)
  await button(page, '挂作品').click()
  await fill(page, '纸窗')
  await button(page, '挂上展墙').click()
  const video = page.locator('dialog video')
  const source = async () => {
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0)
    return video.evaluate((v: HTMLVideoElement) => v.currentSrc)
  }
  await expect(video).toBeVisible({ timeout: 2800 })
  const first = await source()
  await page.keyboard.press('Escape')
  await expect(video).toHaveCount(0)
  await button(page, '挂作品').click()
  await input(page, '作品标题').fill('纸窗改名')
  await button(page, '更新展墙').click()
  await expect(button(page, '查看刚挂的作品')).toBeVisible({ timeout: 1500 })
  await expect(video).toHaveCount(0)
  await button(page, '挂作品').click()
  await input(page, '成品图').setInputFiles(await picture(page, 480, 900))
  await button(page, '更新展墙').click()
  await expect(video).toBeVisible()
  expect(await source() === first).toBe(true)
  const print = page.getByAltText('纸窗改名', { exact: true })
  await expect.poll(() => print.evaluate((img: HTMLImageElement) => img.naturalHeight)).toBe(768)
  await video.evaluate((v: HTMLVideoElement) => { v.src = 'data:video/mp4;base64,AAAA' })
  await expect(video).toHaveCount(0, { timeout: 1700 })
  await button(page, '查看刚挂的作品').click()
  await expect(page.getByRole('heading', { name: '纸窗改名' })).toBeVisible()
})

test('本机挂横图和过程稿，点开原图后从工作台返回，刷新、换图、撤下', async ({ page }) => {
  await enter(page)
  const before = await wall(page)
  await button(page, '挂作品').click()
  await expect(page.getByRole('dialog')).toContainText('101 教室')
  await fill(page, '窗边')
  await input(page, '过程图').setInputFiles(await picture(page, 400, 720))
  await input(page, '过程说明').fill('试过两种折法。')
  await button(page, '挂上展墙').click()
  await expect(work(page, '窗边')).toHaveAccessibleDescription('平面构成，未看')
  expect(await wall(page)).toEqual(before.map(name => name?.replace('初阳', '窗边')))
  await work(page, '窗边').click()
  const img = page.locator('.reader-stage img')
  await expect.poll(() => img.evaluate(i => (i as HTMLImageElement).naturalWidth)).toBe(1280)
  await expect(page.locator('#work-reader')).toContainText('环境设计')
  await button(page, '放大').click()
  await button(page, '查看工作台').click()
  await expect(page.locator('figcaption')).toContainText('试过两种折法。')
  await button(page, '返回成品').click()
  await expect(page.locator('output')).toHaveText('150%')
  await button(page, '返回展墙').click()
  await expect(work(page, '窗边')).toHaveAccessibleDescription('平面构成，已看')
  await enter(page)
  await expect(work(page, '窗边')).toHaveAccessibleDescription('平面构成，已看')
  const slot = (await wall(page)).indexOf('查看作品《窗边》')
  await button(page, '挂作品').click()
  await input(page, '成品图').setInputFiles(await picture(page, 480, 960))
  await input(page, '作品标题').fill('窄窗')
  await button(page, '移除过程图').click()
  await button(page, '更新展墙').click()
  await expect(work(page, '窄窗')).toHaveAccessibleDescription('平面构成，未看')
  expect((await wall(page))[slot]).toBe('查看作品《窄窗》')
  await work(page, '窄窗').click()
  await expect.poll(() => img.evaluate(i => (i as HTMLImageElement).naturalHeight)).toBe(960)
  await expect(button(page, '查看工作台')).toHaveCount(0)
  await button(page, '返回展墙').click()
  await button(page, '挂作品').click()
  await button(page, '撤下作品').click()
  await button(page, '确认撤下').click()
  await expect(work(page, '初阳')).toBeVisible()
  expect((await wall(page))[slot]).toBe('查看作品《初阳》')
  await enter(page)
  await expect(work(page, '初阳')).toBeVisible()
  await expect(work(page, '窄窗')).toHaveCount(0)
})

test('键盘输入不触发角色、复位或出门，损坏图片和取消均保留原展墙', async ({ page }) => {
  await enter(page)
  const initial = await wall(page)
  const pose = () => page.evaluate(async () => {
    const path = performance.getEntriesByType('resource').find(e => new URL(e.name).pathname === '/src/world/visit.ts')!.name
    const { useVisit } = await import(path) as typeof import('../src/world/visit')
    return { ...useVisit.getState().pose }
  })
  const start = await pose()
  await button(page, '挂作品').click()
  await input(page, '作品标题').pressSequentially('wasder')
  await expect(input(page, '作品标题')).toHaveValue('wasder')
  await input(page, '成品图').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('oops') })
  await expect(page.getByRole('alert')).toContainText('图片')
  await expect(button(page, '挂上展墙')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(button(page, '挂作品')).toBeFocused()
  expect(await wall(page)).toEqual(initial)
  expect(await pose()).toEqual(start)
})

test('手机竖屏换课后可发布，操作区可达，旋转后可看原图', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
  await enter(page)
  await button(page, '挂作品').tap()
  await fill(page, '一张色纸')
  await page.getByRole('radio', { name: '色彩表达' }).check()
  await expect(button(page, '挂上展墙')).toBeInViewport()
  await button(page, '挂上展墙').tap()
  await button(page, '跳过挂画').tap({ timeout: 2700 })
  await expect(work(page, '一张色纸')).toHaveAccessibleDescription('色彩表达，未看')
  await expect(work(page, '青庭')).toHaveCount(1)
  await button(page, '查看刚挂的作品').tap({ timeout: 3500 })
  await expect(page.getByRole('heading', { name: '一张色纸' })).toBeVisible()
  await page.setViewportSize({width: 844, height: 390})
  await expect(page.getByRole('heading', { name: '一张色纸' })).toBeVisible()
  await button(page, '返回展墙').tap()
  await button(page, '挂作品').tap()
  await expect(button(page, '挂上展墙')).toBeInViewport()
  const body = page.locator('.publish-body')
  await body.evaluate(el => { el.scrollTop = el.scrollHeight })
  expect(await body.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
  await expect(input(page, '过程图')).toBeInViewport()
  await button(page, '取消').tap()
  await page.close()
})

test('禁用 IndexedDB 仍可浏览，保存失败不会替换现有作品', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('blocked', 'SecurityError') } })
  })
  await enter(page)
  const initial = await wall(page)
  await button(page, '挂作品').click()
  await fill(page, '窗边')
  await button(page, '挂上展墙').click()
  await expect(page.getByRole('alert')).toContainText('无法保存')
  await button(page, '取消').click()
  expect(await wall(page)).toEqual(initial)
  await work(page, '青庭').click()
  await expect(button(page, '查看工作台')).toBeVisible()
})

test('二楼材料实验可以独立挂图，保留风廊与楼下原有展位', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page)
  const original = await wall(page)
  await button(page, '返回一楼').click()
  await expect(button(page, '进入 101 教室')).toBeVisible()
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/src/world/visit.ts')!.name
    const { useVisit } = await import(url) as typeof import('../src/world/visit')
    useVisit.getState().setStairState(2, false)
  })
  await button(page, '进入 201 教室').click()
  await button(page, '挂作品').click()
  await expect(page.getByRole('dialog')).toContainText('201 教室')
  await page.getByRole('radio', { name: '材料实验' }).check()
  await fill(page, '纸窗')
  await button(page, '挂上展墙').click()
  await expect(button(page, '查看刚挂的作品')).toBeVisible({ timeout: 1500 })
  await expect(work(page, '纸窗')).toHaveAccessibleDescription('材料实验，未看')
  await expect(work(page, '风廊')).toBeVisible()
  await button(page, '返回二楼').click()
  await expect(button(page, '进入 201 教室')).toHaveAccessibleDescription('暂无新作')
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/src/world/visit.ts')!.name
    const { useVisit } = await import(url) as typeof import('../src/world/visit')
    useVisit.getState().setStairState(1, false)
  })
  await button(page, '进入 101 教室').click()
  await expect(page.locator('.work-target')).toHaveCount(4)
  expect(await wall(page)).toEqual(original)
})

test('横屏手机可以滚到过程稿，页脚不压住表单', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true })
  await enter(page)
  await button(page, '挂作品').tap()
  const body = page.locator('.publish-body')
  await body.evaluate(el => { el.scrollTop = el.scrollHeight })
  expect(await body.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
  const study = (await input(page, '过程图').boundingBox())!
  expect(study.y + study.height).toBeLessThanOrEqual((await page.locator('.publish-bottom').boundingBox())!.y)
  await page.close()
})

test('挂画期间另一页撤下作品，片尾恢复示例并收起失效的查看按钮', async ({ page, context }) => {
  const other = await context.newPage()
  await other.emulateMedia({ reducedMotion: 'reduce' })
  await enter(other)
  await enter(page)
  await button(page, '挂作品').click()
  await fill(page, '纸鸢')
  await button(page, '挂上展墙').click()
  const clip = page.locator('dialog video')
  await expect.poll(() => clip.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0)
  // Hold the actual film while the other tab completes its independent storage transaction.
  await clip.evaluate((v: HTMLVideoElement) => v.pause())
  await expect(work(other, '纸鸢')).toBeVisible()
  await button(other, '挂作品').click()
  await button(other, '撤下作品').click()
  await button(other, '确认撤下').click()
  await expect(work(other, '初阳')).toBeVisible()
  await expect(page.getByAltText('纸鸢')).toBeVisible({ timeout: 1000 })
  await clip.evaluate((v: HTMLVideoElement) => { v.currentTime = 2.8; return v.play() })
  await expect(clip).toHaveCount(0, { timeout: 1300 })
  await expect(work(page, '初阳')).toBeVisible()
  await expect(button(page, '查看刚挂的作品')).toHaveCount(0, { timeout: 1200 })
  await other.close()
})

test('另一页挂图后大厅不误亮灯，阅读时延后换图，旧表单不能覆盖更新的过程稿', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page)
  const other = await context.newPage()
  await other.emulateMedia({ reducedMotion: 'reduce' })
  await other.goto('/')
  await button(other, '进入学院').click()
  const door = button(other, '进入 101 教室')
  await expect(door).toHaveAccessibleDescription('暂无新作')
  await button(page, '挂作品').click()
  await fill(page, '纸窗')
  await button(page, '挂上展墙').click()
  await expect(work(page, '纸窗')).toBeVisible()
  await expect.poll(() => other.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/src/world/visit.ts')!.name
    const { useVisit } = await import(url) as typeof import('../src/world/visit')
    return useVisit.getState().catalogue.local.composition?.title
  }), { timeout: 3000 }).toBe('纸窗')
  await expect(door).toHaveAccessibleDescription('暂无新作')
  await door.click()
  await work(other, '纸窗').click()
  await expect(other.locator('.art-info p')).toBeVisible()
  await button(page, '挂作品').click()
  await input(page, '作品标题').fill('纸窗二稿')
  await input(page, '成品图').setInputFiles(await picture(page, 620, 830))
  await button(page, '更新展墙').click()
  await expect(work(page, '纸窗二稿')).toBeVisible()
  await expect(other.getByRole('heading', { name: '纸窗', exact: true })).toBeVisible()
  await button(other, '返回展墙').click()
  await expect(work(other, '纸窗二稿')).toBeVisible()
  await button(other, '挂作品').click()
  await button(page, '挂作品').click()
  await input(page, '过程图').setInputFiles(await picture(page))
  await input(page, '过程说明').fill('折痕更浅的尝试')
  await button(page, '更新展墙').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await input(other, '作品标题').fill('旧稿')
  await button(other, '更新展墙').click()
  await expect(other.getByRole('alert')).toContainText('刷新页面')
  await button(other, '撤下作品').click()
  await button(other, '确认撤下').click()
  await expect(other.getByRole('alert')).toContainText('刷新页面')
  await other.close()
  await enter(page)
  await work(page, '纸窗二稿').click()
  await button(page, '查看工作台').click()
  await expect(page.locator('figcaption')).toContainText('折痕更浅的尝试')
})

test('缺少 randomUUID 时也能挂图，透明预览用白色纸底，原图保留透明', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(crypto, 'randomUUID', { value: undefined }) })
  await enter(page)
  await button(page, '挂作品').click()
  await fill(page, '透明练习')
  const data = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1])
  await input(page, '成品图').setInputFiles({
    name: 'clear.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64'),
  })
  await button(page, '挂上展墙').click()
  await button(page, '跳过挂画').click({ timeout: 2700 })
  await expect(work(page, '透明练习')).toBeVisible({ timeout: 3000 })
  const pixels = await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/src/world/visit.ts')!.name
    const { useVisit } = await import(url) as typeof import('../src/world/visit')
    const item = useVisit.getState().catalogue.local.composition!
    const ctx = document.createElement('canvas').getContext('2d')!
    return Promise.all([item.preview, item.original].map(async src => {
      const img = new Image()
      img.src = src
      await img.decode()
      ctx.clearRect(0, 0, 1, 1)
      ctx.drawImage(img, 0, 0)
      return [...ctx.getImageData(0, 0, 1, 1).data]
    }))
  })
  expect(pixels[0]).toEqual([255, 255, 255, 255])
  expect(pixels[1][3]).toBe(0)
})
