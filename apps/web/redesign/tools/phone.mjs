// Run against a local production preview. Frame timings depend on the host
// GPU and screen refresh rate. Report them separately from functional checks.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const origin = new URL(process.argv[2] || 'http://127.0.0.1:4173/').origin
const rate = Number(process.argv[3] || 4)
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (/crashed|unable to preventDefault inside passive/i.test(message.text())) errors.push(message.text())
  })
  // Exercise the same built-in scorecards every run, without a live feed.
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate })
  await page.goto(origin + '/?snap=0#top')
  await page.waitForFunction(() => window.__urja?.store.flags.preloaderDone)
  await page.waitForFunction(() => document.querySelector('.theatre canvas')?.style.visibility === 'visible')
  const { result } = await cdp.send('Runtime.evaluate', { expression: 'window' })
  const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId })
  assert.equal(listeners.filter(l => l.type === 'touchmove' && !l.passive).length, 0)

  await page.waitForTimeout(1200)
  for (const [from, to] of [[0, 4], [4, 0]]) {
    const timings = await page.evaluate(async ([from, to]) => {
      const unit = window.__urja.store.view.U
      const intervals = []
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
      const start = await frame()
      let t = start
      while (t - start < 4200) {
        const next = await frame()
        intervals.push(next - t)
        t = next
        const progress = Math.min(1, (t - start) / 4200)
        window.scrollTo(0, (from + (to - from) * progress) * unit)
      }
      intervals.sort((a, b) => a - b)
      return {
        fps: Math.round(1000 * intervals.length / (t - start)),
        p95ms: Math.round(intervals[Math.floor(intervals.length * .95)]),
        over50ms: intervals.filter(ms => ms > 50).length,
      }
    }, [from, to])
    console.log({ rate, from, to, ...timings })
    await page.waitForFunction(stop =>
      document.querySelector('.era-index')?.dataset.step === String(stop) &&
      document.querySelector('.theatre canvas')?.style.visibility === 'visible', to)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
