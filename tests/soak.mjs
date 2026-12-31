import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto((process.env.GAME_URL || 'http://127.0.0.1:5178') + '/?debug')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await page.waitForFunction(() => window.metroStats?.()?.lotCount > 500)
  await click('主菜单')
  await click('新建城市')
  await click('海湾都市圈 · 扩展大城')
  await page.waitForFunction(() => window.metroStats().lotCount > 3000)
  await click('4倍速')
  await click('区域地图')
  await click('西原')
  await page.waitForTimeout(2000)
  const r = await page.evaluate(async () => {
    const start = performance.now(),
      before = window.metroStats()
    const frames = []
    let last = start
    await new Promise((resolve) => {
      const frame = (t) => {
        if (t > last) frames.push(t - last)
        last = t
        if (t - start >= 30000) resolve()
        else requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    frames.sort((a, b) => a - b)
    return {
      before,
      after: window.metroStats(),
      fps: (frames.length * 1000) / (last - start),
      p95: frames[Math.floor(frames.length * 0.95)],
      slow: frames.filter((v) => v > 34).length,
      max: frames.at(-1),
    }
  })
  await mkdir('test-results/phase5', { recursive: true })
  await writeFile('test-results/phase5/soak.json', JSON.stringify(r, null, 2))
  assert.deepEqual(errors, [])
  assert.ok(
    r.after.tick - r.before.tick >= 80 &&
      r.after.journeys > r.before.journeys &&
      r.after.rerouted > r.before.rerouted &&
      r.after.completed > r.before.completed,
  )
  console.log('SOAK PASSED', r.fps, r.p95, r.slow, r.max)
} finally {
  await browser.close()
}
