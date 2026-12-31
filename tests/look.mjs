import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('console', (m) => console.log(m.type(), m.text().slice(0, 600)))
  page.on('pageerror', (m) => console.log(m.message, m.stack?.slice(0, 380)))
  await page.goto('http://127.0.0.1:5178')
  await page.waitForTimeout(4500)
  console.log(await page.evaluate(() => [document.body.innerText.slice(0, 300), window.metroStats?.()]))
  await page.screenshot({ path: 'test-results/look.jpg', quality: 92 })
  await page.waitForTimeout(1800)
  console.log(await page.evaluate(() => window.metroStats?.()))
} finally {
  await browser.close()
}
