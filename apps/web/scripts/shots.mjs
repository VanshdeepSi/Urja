// Screenshot harness: drives the real app in Chrome (SwiftShader WebGL) and captures frames.
// Usage: node scripts/shots.mjs [--url http://127.0.0.1:5173/] [--out /tmp/urja-shots]
//        [--viewport 1440x900] [--mobile] [--scroll 0,0.25,0.5] [--wait 2500] [--reduced]
//        [--prefix name] [--full]
// --scroll takes fractions of the total scrollable height (or absolute px with "px" suffix).
// Prints console errors / page errors so callers can fail fast.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def }
const flag = name => args.includes('--' + name)
const url = opt('url', 'http://127.0.0.1:5173/')
const out = opt('out', '/tmp/urja-shots')
const mobile = flag('mobile')
const [vw, vh] = opt('viewport', mobile ? '390x844' : '1440x900').split('x').map(Number)
const waitMs = Number(opt('wait', '2500'))
const scrolls = opt('scroll', '0').split(',')
const prefix = opt('prefix', mobile ? 'mobile' : 'desktop')
fs.mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
})
const context = await browser.newContext({
  viewport: { width: vw, height: vh },
  deviceScaleFactor: mobile ? 2 : 1,
  isMobile: mobile,
  hasTouch: mobile,
  reducedMotion: flag('reduced') ? 'reduce' : 'no-preference',
})
const page = await context.newPage()
const problems = []
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', e => problems.push(`[pageerror] ${e.message}`))
// Flag any runtime network fetch that leaves the local dev server, and any failed request (with its URL).
page.on('request', r => { const u = r.url(); if (!/^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:)/.test(u)) problems.push(`[external-request] ${u}`) })
page.on('response', r => { if (r.status() >= 400) problems.push(`[http ${r.status()}] ${r.url()}`) })
page.on('requestfailed', r => problems.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText ?? ''}`))
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(waitMs)
for (const s of scrolls) {
  const y = await page.evaluate(s => {
    const max = document.documentElement.scrollHeight - innerHeight
    const target = s.endsWith('px') ? parseFloat(s) : parseFloat(s) * max
    // Prefer the app's smooth-scroll instance when present so ScrollTrigger stays in sync.
    if (window.__lenis) window.__lenis.scrollTo(target, { immediate: true, force: true })
    else window.scrollTo(0, target)
    return Math.round(target)
  }, s)
  await page.waitForTimeout(waitMs)
  const file = path.join(out, `${prefix}-${String(s).replace(/[^0-9a-z.]/gi, '')}.png`)
  await page.screenshot({ path: file, fullPage: flag('full') })
  console.log(`shot ${file} (scrollY=${y})`)
}
if (problems.length) console.log('CONSOLE PROBLEMS:\n' + problems.slice(0, 40).join('\n'))
else console.log('console clean')
await browser.close()
