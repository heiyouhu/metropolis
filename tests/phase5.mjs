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
page.setDefaultTimeout(9000)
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
const url = (process.env.GAME_URL || 'http://127.0.0.1:5178') + '/?debug'
async function city(name) {
  await click('主菜单')
  await click('新建城市')
  await click(name)
}
async function slide(name, n) {
  const input = page.getByRole('slider', { name, exact: true })
  await input.press('Home')
  for (let i = 0; i < n; i++) await input.press('ArrowRight')
}
try {
  await page.goto(url)
  await wait('lotCount', 568)
  await city('开始建设')
  await wait('lotCount', 0)
  await click('暂停')
  await click('道路')
  await click('道路')
  await click('绘制自由立交')
  const segment = async (a, b, k, n) => {
    await tap(...a)
    await tap(...b)
    await tap(...k)
    await wait('projects', n)
  }
  await segment([-6, 0], [0, 0], [-3, 0], 1)
  await click('主线 0 → 1 层')
  await click('起 · 一层')
  await click('终 · 地面')
  await click('绘制自由立交')
  await segment([0, 0], [5, 0], [2, 0], 2)
  await click('主线 1 → 0 层')
  await click('单向匝道')
  await click('绘制自由立交')
  await segment([0, 0], [0, 5], [1, 2], 3)
  await click('选择')
  await page.waitForTimeout(500)
  await capture('freeway5')
  await tap(0, 0)
  await click('红绿灯')
  await slide('信号周期', 22)
  await slide('东西左转', 4)
  await slide('南北左转', 6)
  await click('应用配时')
  await page.waitForFunction(() => window.metroStats().signals[0]?.leftNS === 6)
  await click('4倍速')
  await capture('left5')
  await click('关闭')
  await page.waitForTimeout(1200)
  await page.reload()
  await wait('projects', 3)
  const loaded = await stats()
  assert.equal(loaded.signals[0].leftEW, 4)
  assert.deepEqual(
    loaded.spans.map((v) => v.single),
    [false, false, true],
  )
  console.log('restored', loaded.spans, loaded.signals)
  await city('海岬立交 · 双层互通')
  await wait('projects', 10)
  await click('4倍速')
  await page.waitForFunction(() => window.metroStats().onRamp > 0)
  await page.waitForTimeout(1000)
  await capture('stack5')
  await click('放大')
  await click('放大')
  await capture('ramp5')
  await city('海湾都市圈 · 扩展大城')
  await page.waitForFunction(() => window.metroStats().lotCount > 3000)
  await click('4倍速')
  await page.waitForFunction(() => {
    const s = window.metroStats()
    return s.drivers > 0 && s.walking > 0 && s.journeys > 100 && s.rerouted > 0
  })
  await click('财政与人口')
  await click('居民出行')
  await page.locator('.trip-row').first().click()
  await page.waitForFunction(() => window.metroStats().watched > 0)
  await click('定位当前行程')
  await capture('commute5')
  await page.getByRole('spinbutton').fill('812')
  await click('查询')
  await wait('watched', 812)
  await click('关闭')
  await click('区域地图')
  await click('东岸')
  await page.waitForTimeout(1200)
  await capture('district5')
  console.log('large', await stats())
  await city('打开新的示范城')
  await wait('lotCount', 568)
  for (let i = 0; i < 3; i++) await click('放大')
  await page.waitForTimeout(1300)
  await capture('towers5')
  await click('数据图层')
  await click('黄昏')
  await click('关闭')
  await page.waitForTimeout(800)
  await capture('golden5')
  assert.deepEqual(errors, [])
  console.log('PHASE 5 PASSED')
} catch (e) {
  console.error(errors.slice(-3), await stats(), await page.locator('body').innerText())
  await capture('fail5')
  throw e
} finally {
  await browser.close()
}
