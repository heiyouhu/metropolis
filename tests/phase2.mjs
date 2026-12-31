import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('test-results', { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 250))
})
page.on('requestfailed', (r) => {
  if (!r.failure().errorText.includes('ABORTED')) errors.push(r.url())
})
page.setDefaultTimeout(5000)
const button = (name) => page.getByRole('button', { name, exact: true })
const click = async (name) => button(name).click()
const capture = async (name) => {
  await page.waitForTimeout(250)
  await page.screenshot({ path: 'test-results/' + name + '.jpg', quality: 94 })
}
const stats = () => page.evaluate(() => window.metroStats())
const wait = async (prop, n) =>
  page.waitForFunction(([k, n]) => window.metroStats?.()[k] === n, [prop, n])
// Screen projection for the initial empty-city camera. All city changes use real controls.
function at(x, z, y = 0.02) {
  const d = Math.sqrt(189),
    u = Math.sqrt(125),
    k = 450 / Math.tan((19.5 * Math.PI) / 180) / (d - (5 * x + 8 * y + 10 * z) / d)
  return [720 + (k * (10 * x - 5 * z)) / u, 450 + (k * (((5 * x + 10 * z) * 8) / u - u * y)) / d]
}
const tap = async (...args) => page.mouse.click(...at(...args))
async function drag(a, b) {
  await page.mouse.move(...at(...a))
  await page.mouse.down()
  await page.mouse.move(...at(...b), { steps: 8 })
  await page.mouse.up()
}
const url = (process.env.GAME_URL || 'http://127.0.0.1:5178') + '/?debug'
const go = (name) => click('区域地图').then(() => click(name))
try {
  if (process.env.LEGACY_URL) {
    await page.goto(process.env.LEGACY_URL + '/?debug')
    await wait('lotCount', 568)
    await click('暂停')
    await click('保存城市')
    await page.getByText('已保存 · 澜湾市').waitFor()
    // Use the browser's own IndexedDB copy operation between the two isolated origins.
    const backup = await page.context().storageState({ indexedDB: true })
    const old = backup.origins.find((r) => r.origin === process.env.LEGACY_URL)
    assert.ok(old.indexedDB[0].stores[0].records.length >= 2)
    old.origin = new URL(url).origin
    const restored = await browser.newContext({ storageState: backup })
    const reader = await restored.newPage()
    await reader.goto(url)
    await reader.waitForFunction(() => window.metroStats?.().lotCount === 568)
    await reader.getByRole('button', { name: '城市菜单' }).click()
    await reader.getByText('载入城市').click()
    await reader.locator('button.entry').filter({ hasText: '澜湾市' }).first().click()
    await reader.getByText('欢迎来到澜湾市').waitFor()
    assert.equal(await reader.evaluate(() => window.metroStats().cash), 328450)
    await restored.close()
    console.log('Legacy auto and manual save restored')
  }
  await page.goto(url)
  await wait('lotCount', 568)
  await page.waitForFunction(() => window.metroStats().queued >= 3 && window.metroStats().completed > 0)
  await click('主菜单')
  await click('新建城市')
  await click('开始建设')
  await wait('lotCount', 0)
  await click('暂停')
  await click('道路')
  await drag([-4, 0], [4, 0])
  await wait('lotCount', 9)
  await drag([0, -3], [0, 3])
  await wait('lotCount', 15)
  await click('道路')
  await click('改为林荫大道')
  await drag([-4, 0], [4, 0])
  await wait('cash', 77825)
  await click('选择')
  await tap(0, 0)
  await click('30')
  await page.getByText('限速 · 30 km/h').waitFor()
  await click('交替让行')
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('.options button.active')).some(
      (el) => el.textContent === '交替让行',
    ),
  )
  await capture('control')
  await click('关闭')
  await click('公园')
  await tap(2, 2)
  await wait('lotCount', 16)
  await click('道路')
  await click('道路')
  await click('自动绕行 · 双向路')
  await drag([1, 2], [4, 2])
  await page.waitForFunction(() => window.metroStats().lotCount > 16)
  await click('选择')
  await click('区域地图')
  await capture('atlas')
  await click('东岸')
  await wait('centerX', 65)
  await click('道路')
  const count = (await stats()).lotCount
  await drag([-2, 0], [2, 0])
  await wait('lotCount', count + 5)
  await click('选择')
  await capture('expanded')
  await page.waitForTimeout(250)
  await page.reload()
  await wait('lotCount', count + 5)
  await tap(0, 0)
  await page.getByText('限速 · 30 km/h').waitFor()
  assert.ok(await page.getByText('交替让行').evaluate((e) => e.classList.contains('active')))
  await click('关闭')
  await click('主菜单')
  await click('新建城市')
  await click('临港都会区 · 三城联动')
  await page.waitForFunction(() => window.metroStats().lotCount > 1500)
  await click('4倍速')
  await page.waitForTimeout(3000)
  console.log('large', await stats())
  await go('西原')
  await wait('centerX', -64)
  await page.waitForTimeout(1200)
  await capture('west')
  await go('东岸')
  await wait('centerX', 65)
  await page.waitForTimeout(1200)
  await capture('east')
  await click('财政与人口')
  await capture('statistics')
  await click('关闭')
  for (let i = 0; i < 7; i++) await click('缩小')
  await page.waitForTimeout(1300)
  await capture('wide')
  console.log('wide', await stats())
  assert.deepEqual(errors, [])
  console.log('PHASE 2 PASSED')
} catch (e) {
  console.error(errors, await stats(), await page.locator('body').innerText())
  await capture('failure2')
  throw e
} finally {
  await browser.close()
}
