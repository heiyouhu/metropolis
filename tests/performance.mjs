import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const name = process.argv[2] || 'phase5',
  dir = 'test-results/' + name
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const results = {}
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const start = Date.now()
  await page.goto((process.env.GAME_URL || 'http://127.0.0.1:5178') + '/?debug')
  await page.waitForFunction(() => window.metroStats?.()?.lotCount > 500)
  results.bootMs = Date.now() - start
  const click = async (name) => page.getByRole('button', { name, exact: true }).click()
  for (const scene of [
    'overview',
    'street',
    'region',
    'megacity',
    'far',
    'hub',
    'ramp',
    'motion',
    'evening',
    'stack',
    'bay',
    'panorama',
  ]) {
    if (scene === 'stack') {
      await click('主菜单')
      await click('新建城市')
      await click('海岬立交 · 双层互通')
      await page.waitForFunction(() => window.metroStats().projects === 10)
      await click('4倍速')
    }
    if (scene === 'bay') {
      await click('主菜单')
      await click('新建城市')
      await click('海湾都市圈 · 扩展大城')
      await page.waitForFunction(() => window.metroStats().lotCount > 3000)
      await click('4倍速')
      await click('区域地图')
      await click('东岸')
    }
    if (scene === 'panorama') for (let i = 0; i < 7; i++) await click('缩小')
    if (scene === 'street') for (let i = 0; i < 4; i++) await click('放大')
    if (scene === 'region') {
      await click('回到市中心')
      for (let i = 0; i < 3; i++) await click('缩小')
      await page.mouse.move(720, 450)
      const d = await page.evaluate(() => window.metroStats().distance)
      if (d < 49) await page.mouse.wheel(0, (100 * Math.log(d / 49)) / Math.log(0.95))
    }
    if (scene === 'megacity') {
      await click('主菜单')
      await click('新建城市')
      await click('临港都会区 · 三城联动')
      await page.waitForFunction(() => window.metroStats().lotCount > 1500)
      await click('4倍速')
    }
    if (scene === 'hub') {
      await click('主菜单')
      await click('新建城市')
      await click('云港枢纽 · 苜蓿叶立交')
      await page.waitForFunction(() => window.metroStats().projects === 4)
      await click('4倍速')
    }
    if (scene === 'ramp') {
      await click('放大')
      await click('放大')
    }
    if (scene === 'evening') {
      await click('数据图层')
      await click('黄昏')
      await click('关闭')
    }
    if (scene === 'far') {
      for (let i = 0; i < 7; i++) await click('缩小')
    }
    await page.waitForTimeout(1750)
    if (scene === 'motion') await page.keyboard.down('q')
    const r = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let last = performance.now(),
            start = last,
            times = []
          function frame(t) {
            if (t > last) times.push(t - last)
            last = t
            if (t - start < 4000) return requestAnimationFrame(frame)
            times.sort((a, b) => a - b)
            resolve({
              ...window.metroStats(),
              averageFPS: +((times.length * 1000) / (t - start)).toFixed(2),
              p95ms: +times[Math.floor(times.length * 0.95)].toFixed(2),
              slow: times.filter((v) => v > 34).length,
            })
          }
          requestAnimationFrame(frame)
        }),
    )
    if (scene === 'motion') await page.keyboard.up('q')
    results[scene] = r
    console.log(scene, r)
    await page.screenshot({ path: dir + '/' + scene + '.jpg', quality: 95 })
  }
  await writeFile(dir + '/metrics.json', JSON.stringify(results, null, 2))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
