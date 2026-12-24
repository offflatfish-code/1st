import { expect, test, type Page } from '@playwright/test'

const door = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function state(page: Page) {
  return page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/src/world/visit.ts')!.name
    const { useVisit } = await import(url) as typeof import('../src/world/visit')
    const { room, floor, pose, onStairs, passage } = useVisit.getState()
    return { room, floor, pose: { ...pose }, onStairs, passage }
  })
}

async function arrived(page: Page, label: string) {
  await expect(page.locator('.place')).toHaveText(label)
  await expect.poll(async () => (await state(page)).passage, { intervals: [50] }).toBeNull()
}

async function hall(page: Page) {
  await page.goto('/')
  await expect(door(page, '进入学院')).toBeVisible()
  const outside = await state(page)
  await page.keyboard.press('e')
  await arrived(page, '一楼大厅')
  return outside
}

// Release against live coordinates so that slower WebGL frames take the same path.
async function walk(page: Page, key: 'w' | 'a' | 's' | 'd', until: number, pushRail = false) {
  const axis = key === 'a' || key === 'd' ? 'x' : 'z'
  const sign = key === 'a' || key === 'w' ? -1 : 1
  await page.keyboard.down(key)
  try {
    await expect.poll(async () => sign * (await state(page)).pose[axis], { intervals: [30] })
      .toBeGreaterThan(sign * until)
    if (pushRail) await page.waitForTimeout(400)
  } finally {
    await page.keyboard.up(key)
  }
  await page.waitForTimeout(180) // Allow normal deceleration before turning.
  return state(page)
}

test('一楼大厅可从楼梯中段折返，护栏阻止横穿', async ({ page }) => {
  await hall(page)
  await walk(page, 'w', 0.2)
  const side = await walk(page, 'd', 1.6, true)
  expect(side.pose.x).toBeLessThan(2.13)
  expect(side).toMatchObject({ floor: 1, onStairs: false, pose: { y: 0 } })
  await walk(page, 's', 2.45)
  await walk(page, 'd', 3.03)
  const middle = await walk(page, 'w', 0.2)
  expect(middle).toMatchObject({ floor: 1, onStairs: true })
  expect(middle.pose.y).toBeGreaterThan(0.8)
  expect(middle.pose.y).toBeLessThan(1.6)
  await expect(door(page, '走出学院')).toHaveCount(0)
  await expect(door(page, '进入 101 教室')).toHaveCount(0)
  await page.keyboard.press('e')
  expect(await state(page)).toEqual(middle)
  const inside = await walk(page, 'a', 2.65, true)
  expect(inside.pose.x).toBeGreaterThan(2.13)
  expect(inside.pose.y).toBeCloseTo(middle.pose.y, 2)
  const landing = await walk(page, 's', 2.25)
  expect(landing).toMatchObject({ floor: 1, onStairs: false, pose: { y: 0 } })
  await expect(door(page, '进入 101 教室')).toBeVisible()
})

test('上楼、进 201 看图、逐段原位返回，再沿原楼梯下楼走出学院', async ({ page }) => {
  const outside = await hall(page)
  const foot = await walk(page, 'd', 3.03)
  await page.keyboard.press('e')
  expect(await state(page)).toEqual(foot)
  const top = await walk(page, 'w', -2.12)
  expect(top).toMatchObject({ floor: 2, onStairs: false, pose: { y: 2.4 } })
  await arrived(page, '二楼大厅')
  await expect(door(page, '走出学院')).toHaveCount(0)
  await expect(door(page, '进入 101 教室')).toHaveCount(0)
  await expect(door(page, '进入 201 教室')).toBeVisible()
  const upstairs = await walk(page, 'a', -2.34)
  await page.keyboard.press('e')
  await arrived(page, '201 教室')
  const studio = await state(page)
  const frame = page.getByRole('button', { name: /^查看作品/ }).nth(1)
  const selected = await frame.getAttribute('aria-label')
  await frame.click()
  await expect(page.getByRole('dialog')).toHaveAttribute('data-phase', 'reading')
  expect(selected).toContain(await page.getByRole('dialog').getByRole('heading').innerText())
  await page.keyboard.press('e')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await state(page)).toEqual(studio)
  await door(page, '返回二楼').click()
  await arrived(page, '二楼大厅')
  expect(await state(page)).toEqual(upstairs)
  await walk(page, 'd', 3.03)
  const down = await walk(page, 's', -0.2)
  expect(down).toMatchObject({ floor: 2, onStairs: true })
  expect(down.pose.y).toBeGreaterThan(0.8)
  expect(down.pose.y).toBeLessThan(1.6)
  await walk(page, 's', 2.25)
  await arrived(page, '一楼大厅')
  await door(page, '走出学院').click()
  await arrived(page, '学院入口')
  expect(await state(page)).toEqual(outside)
})

test('竖屏摇杆上楼后能点开 201 并回到原平台', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  })
  await page.goto('/')
  await door(page, '进入学院').tap()
  await arrived(page, '一楼大厅')
  const stick = (await page.getByLabel('移动摇杆').boundingBox())!
  const x = stick.x + stick.width / 2, y = stick.y + stick.height / 2
  const touch = await page.context().newCDPSession(page)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 44, y }] })
  await expect.poll(async () => (await state(page)).pose.x, { intervals: [30] }).toBeGreaterThan(3.03)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 44 }] })
  await expect.poll(async () => (await state(page)).pose.z, { intervals: [30] }).toBeLessThan(-2.2)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await arrived(page, '二楼大厅')
  await page.waitForTimeout(180)
  const top = await state(page)
  await door(page, '进入 201 教室').tap()
  await arrived(page, '201 教室')
  await door(page, '返回二楼').tap()
  await arrived(page, '二楼大厅')
  expect(await state(page)).toEqual(top)
  await page.close()
})
