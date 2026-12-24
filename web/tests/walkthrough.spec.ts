import { expect, test, type Page } from '@playwright/test'

const entrance = (page: Page) => page.getByRole('button', { name: '进入学院', exact: true })

async function start(page: Page) {
  await page.goto('/')
  await expect(entrance(page)).toBeVisible({ timeout: 25000 })
  await expect(page.locator('canvas')).toBeVisible()
}

async function arrived(page: Page, label: string) {
  await expect(page.locator('.place')).toHaveText(label)
  await expect.poll(async () => (await pose(page)).passage, { intervals: [50] }).toBeNull()
}

test('经一楼大厅进入 101 教室后能从同一画布回到学院入口', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await start(page)
  const canvas = await page.locator('canvas').elementHandle()
  await entrance(page).click()
  await arrived(page, '一楼大厅')
  await page.getByRole('button', { name: '进入 101 教室' }).click()
  await arrived(page, '101 教室')
  await page.getByRole('button', { name: '返回一楼' }).click()
  await arrived(page, '一楼大厅')
  await page.getByRole('button', { name: '走出学院' }).click()
  await arrived(page, '学院入口')
  expect(await canvas!.evaluate(node => node === document.querySelector('canvas'))).toBe(true)
  expect(errors).toEqual([])
})

// Read the same live pose the camera follows. No test-only API in the application.
async function pose(page: Page) {
  return page.evaluate(async () => {
    // Match the actual module URL, including Vite's hot-reload timestamp.
    const source = performance.getEntriesByType('resource')
      .find(entry => new URL(entry.name).pathname === '/src/world/visit.ts')
    if (!source) throw new Error('场景状态尚未载入')
    const { useVisit } = await import(source.name) as typeof import('../src/world/visit')
    const { pose, passage } = useVisit.getState()
    return { ...pose, passage }
  })
}

test('实际前进、在门前停下、进出后原位恢复', async ({ page }) => {
  await start(page)
  // Face the doorway squarely. An oblique approach should slide past its edge.
  await page.mouse.move(310, 460)
  await page.mouse.down()
  await page.mouse.move(310 + (await pose(page)).yaw / 0.005, 495)
  await page.mouse.up()
  await page.mouse.wheel(0, -145)
  expect(Math.abs((await pose(page)).yaw)).toBeLessThan(0.01)
  await page.keyboard.down('w')
  await expect.poll(async () => (await pose(page)).z).toBeLessThan(0.64)
  await page.waitForTimeout(350)
  await page.keyboard.up('w')
  await page.waitForTimeout(450)
  const before = await pose(page)
  expect(before.z).toBeGreaterThan(0.52)
  const door = entrance(page)
  const screen = (await door.boundingBox())!
  await page.keyboard.press('e')
  await arrived(page, '一楼大厅')
  await page.keyboard.down('ArrowRight')
  await expect.poll(async () => (await pose(page)).x).toBeGreaterThan(0.4)
  await page.keyboard.up('ArrowRight')
  await page.getByRole('button', { name: '走出学院' }).click()
  await arrived(page, '学院入口')
  const back = await pose(page)
  expect(back.x).toBeCloseTo(before.x, 3)
  expect(back.z).toBeCloseTo(before.z, 3)
  expect(back.facing).toBeCloseTo(before.facing, 3)
  expect(back.yaw).toBeCloseTo(before.yaw)
  expect(back.pitch).toBeCloseTo(before.pitch)
  expect(back.zoom).toBeCloseTo(before.zoom)
  await expect.poll(async () => Math.abs((await door.boundingBox())!.y - screen.y)).toBeLessThan(3)
})

test('斜向移动能沿门边滑到外墙，不能走进建筑', async ({ page }) => {
  await start(page)
  await page.keyboard.down('w')
  await expect.poll(async () => (await pose(page)).x).toBeLessThan(-1)
  await page.keyboard.up('w')
  await page.waitForTimeout(400)
  const result = await pose(page)
  expect(result.z).toBeGreaterThan(0.18)
  expect(result.z).toBeLessThan(0.25)
  expect(result.x).toBeGreaterThan(-1.4)
})

test('拖拽、缩放、复位及帮助面板', async ({ page }) => {
  await start(page)
  const before = await pose(page)
  await page.mouse.move(890, 620)
  await page.mouse.down()
  await page.mouse.move(720, 555, { steps: 5 })
  await page.mouse.up()
  await page.mouse.wheel(0, -160)
  await expect.poll(async () => (await pose(page)).zoom).toBeGreaterThan(1)
  expect((await pose(page)).yaw).not.toBe(before.yaw)
  await page.getByRole('button', { name: '视角复位' }).click()
  await expect.poll(async () => (await pose(page)).yaw).toBeCloseTo(before.yaw)
  await page.getByRole('button', { name: '操作说明' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
})

test('点击门的实体也能换场景，按住旧方向键不会在新场景继续走', async ({ page }) => {
  await start(page)
  const door = entrance(page)
  await page.waitForTimeout(300)
  const box = (await door.boundingBox())!
  await page.keyboard.down('w')
  await page.mouse.click(box.x + box.width / 2, box.y + box.height + 24)
  await arrived(page, '一楼大厅')
  const spawn = await pose(page)
  await page.keyboard.down('w')
  await page.waitForTimeout(450)
  await page.keyboard.up('w')
  expect((await pose(page)).z).toBeCloseTo(spawn.z)
})

test('手机触摸摇杆、松开、点门和返回', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  })
  await start(page)
  const stick = page.getByLabel('移动摇杆')
  const rect = (await stick.boundingBox())!
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
  const touch = await page.context().newCDPSession(page)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 44 }] })
  await expect.poll(async () => (await pose(page)).z).toBeLessThan(2.35)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(500)
  const stopped = await pose(page)
  await page.waitForTimeout(250)
  expect((await pose(page)).z).toBeCloseTo(stopped.z)
  await entrance(page).tap()
  await arrived(page, '一楼大厅')
  const back = page.getByRole('button', { name: '走出学院' })
  await expect(back).toBeVisible()
  await page.waitForTimeout(300)
  const anchor = (await back.boundingBox())!
  expect(anchor.x).toBeGreaterThan(15)
  await back.tap()
  await arrived(page, '学院入口')
  expect((await pose(page)).z).toBeCloseTo(stopped.z)
  await page.close()
})

test('打开说明会中断摇杆触控', async ({ browser }) => {
  const page = await browser.newPage({ viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true })
  await start(page)
  const stick = page.getByLabel('移动摇杆')
  const rect = (await stick.boundingBox())!
  const finger = await page.context().newCDPSession(page)
  const point = { x: rect.x + rect.width/2, y: rect.y + rect.height/2, id: 12 }
  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  await page.getByRole('button', { name: '操作说明' }).evaluate(button => (button as HTMLElement).click())
  await expect(page.getByRole('dialog')).toBeVisible()
  const before = await pose(page)
  await finger.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, y: point.y - 40 }] })
  await page.waitForTimeout(450)
  expect((await pose(page)).z).toBeCloseTo(before.z)
  await page.close()
})

test('小屏横向站在门前时，门提示避开小人的帽子', async ({ page }) => {
  await page.setViewportSize({width: 844, height: 390})
  await start(page)
  await page.keyboard.down('w')
  await expect.poll(async () => (await pose(page)).z, { intervals: [50] }).toBeLessThan(0.59)
  await page.keyboard.up('w')
  await page.waitForTimeout(550)
  expect((await pose(page)).z).toBeCloseTo(0.55, 1)
  const box = (await entrance(page).boundingBox())!
  // For this framing the beret starts at y=239. Leave space for the pointer as well.
  expect(box.y + box.height + 6).toBeLessThan(238)
})
