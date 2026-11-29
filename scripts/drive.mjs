// Interaction driver: runs a scripted sequence of real inputs against the app in headless Chrome
// (SwiftShader WebGL) and captures screenshots / values along the way.
//
// Usage: node scripts/drive.mjs steps.json [--url http://127.0.0.1:5173/] [--out /tmp/urja-drive]
//        [--viewport 1440x900] [--mobile] [--reduced] [--prefix name]
// steps.json is an array of step objects (or pass inline JSON instead of a file path):
//   {"wait": 800}                          sleep (ms)
//   {"shot": "name"}                       screenshot -> <out>/<prefix>-<name>.png
//   {"scroll": 0.35}                       jump to fraction of scrollable height (via window.__lenis if present)
//   {"scroll": "1200px", "smooth": true}   scroll to px; smooth uses lenis animated scroll
//   {"wheel": 600, "steps": 6}             real mouse-wheel input (deltaY px split over steps): one gesture, its events
//                                          16 ms apart by their own timestamps (sent without waiting for each ack, so a
//                                          slow SwiftShader main thread cannot stretch it into separate notches);
//                                          "at": [x, y] wheels there instead of the viewport centre
//   {"move": [x, y], "steps": 10}          pointer move (mouse) to viewport coords
//   {"drag": [x1, y1, x2, y2], "steps": 12, "ms": 300}  mouse drag (or touch-like drag on --mobile)
//   {"swipe": [x1, y1, x2, y2], "ms": 250} touch swipe via CDP touch events (works with --mobile)
//   {"tap": [x, y]}                        touch tap
//   {"click": "css selector"}              click element
//   {"key": "ArrowDown"}                   keyboard press (focus stays where it is)
//   {"focus": "css selector"}              focus element
//   {"type": ["css selector", "text"]}     type into an input
//   {"eval": "js expression"}              evaluate in page, print JSON result (e.g. window.__urja?.debug())
//   {"frames": 1200}                       sample rAF for N ms, print frame count / avg / worst frame time
//   {"burst": ["name", 6, 120]}            take 6 screenshots 120 ms apart (captures motion mid-flight)
//   {"until": "js expr", "timeout": 20000} poll every 150 ms until the expression is truthy (prints ok/TIMEOUT + ms)
//   {"settle": 30000}                     until the app is at rest: preloader done, intro done, FSM idle, s damped (see SETTLE)
//   {"settle": 30000, "strict": true}     ...and the wall still and the camera's viewProj unchanged for 8 app frames
//                                          (pixel-identity captures: no sub-pixel drift left)
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def }
const flag = name => args.includes('--' + name)
const src = args[0]
if (!src) { console.error('usage: node scripts/drive.mjs steps.json|\'[json]\' [--url ...]'); process.exit(2) }
const steps = JSON.parse(fs.existsSync(src) ? fs.readFileSync(src, 'utf8') : src)
const url = opt('url', 'http://127.0.0.1:5173/')
const out = opt('out', '/tmp/urja-drive')
const mobile = flag('mobile')
const [vw, vh] = opt('viewport', mobile ? '390x844' : '1440x900').split('x').map(Number)
const prefix = opt('prefix', mobile ? 'mobile' : 'desktop')
fs.mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
})
const context = await browser.newContext({
  viewport: { width: vw, height: vh }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile,
  reducedMotion: flag('reduced') ? 'reduce' : 'no-preference',
})
const page = await context.newPage()
const problems = []
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', e => problems.push(`[pageerror] ${e.message}`))
page.on('request', r => { const u = r.url(); if (!/^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:)/.test(u)) problems.push(`[external-request] ${u}`) })
page.on('response', r => { if (r.status() >= 400) problems.push(`[http ${r.status()}] ${r.url()}`) })
const cdp = await context.newCDPSession(page)
await page.goto(url, { waitUntil: 'networkidle' })

const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
  type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
})
const sleep = ms => page.waitForTimeout(ms)
// The app is at rest: assets + preloader done, wall intro finished, input FSM idle, the damped stage values caught up,
// the camera's damped path position (M3 sCam) has arrived, and at least 4 app frames have run since the step began.
const SETTLE = f0 => `(() => { const u = window.__urja; if (!u) return false; const st = u.store, f = st.flags;
  if (st.time.frame < ${f0} + 4) return false; const intro = !f.webgl || st.wall.introDone;
  const cam = !f.webgl || !u.m3 || !u.m3.cam ? true : Math.abs(u.m3.cam().sCam - st.stage.s) < 2e-3;
  return f.preloaderDone && intro && st.stage.mode === 'idle' && cam &&
  Math.abs(st.stage.sDamped - st.stage.s) < 1e-3 && Math.abs(st.stage.sPal - st.stage.s) < 1e-3 })()`
const shot = async name => { const f = path.join(out, `${prefix}-${name}.png`); await page.screenshot({ path: f }); console.log('shot', f) }

for (const s of steps) {
  if ('wait' in s) await sleep(s.wait)
  else if ('shot' in s) await shot(s.shot)
  else if ('scroll' in s) {
    const y = await page.evaluate(({ v, smooth }) => {
      const max = document.documentElement.scrollHeight - innerHeight
      const t = typeof v === 'string' && v.endsWith('px') ? parseFloat(v) : Number(v) * max
      if (window.__lenis) window.__lenis.scrollTo(t, smooth ? {} : { immediate: true, force: true })
      else window.scrollTo({ top: t, behavior: smooth ? 'smooth' : 'instant' })
      return Math.round(t)
    }, { v: s.scroll, smooth: !!s.smooth })
    console.log('scroll ->', y)
  } else if ('wheel' in s) {
    const n = s.steps || 6, x = s.at ? s.at[0] : vw / 2, y = s.at ? s.at[1] : vh / 2, t0 = Date.now() / 1000
    await page.mouse.move(x, y)
    const sent = []
    for (let i = 0; i < n; i++) {
      sent.push(cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: s.wheel / n, timestamp: t0 + i * 0.016 }))
    }
    await Promise.all(sent)
  } else if ('move' in s) await page.mouse.move(s.move[0], s.move[1], { steps: s.steps || 10 })
  else if ('drag' in s) {
    const [x1, y1, x2, y2] = s.drag; const n = s.steps || 12; const dt = (s.ms || 300) / n
    if (mobile) {
      await touch('touchStart', x1, y1)
      for (let i = 1; i <= n; i++) { await touch('touchMove', x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n); await sleep(dt) }
      await touch('touchEnd', x2, y2)
    } else {
      await page.mouse.move(x1, y1); await page.mouse.down()
      for (let i = 1; i <= n; i++) { await page.mouse.move(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n); await sleep(dt) }
      await page.mouse.up()
    }
  } else if ('swipe' in s) {
    const [x1, y1, x2, y2] = s.swipe; const n = 10; const dt = (s.ms || 250) / n
    await touch('touchStart', x1, y1)
    for (let i = 1; i <= n; i++) { await touch('touchMove', x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n); await sleep(dt) }
    await touch('touchEnd', x2, y2)
  } else if ('tap' in s) { await touch('touchStart', s.tap[0], s.tap[1]); await sleep(40); await touch('touchEnd', s.tap[0], s.tap[1]) }
  else if ('click' in s) await page.click(s.click)
  else if ('key' in s) await page.keyboard.press(s.key)
  else if ('focus' in s) await page.focus(s.focus)
  else if ('type' in s) await page.fill(s.type[0], s.type[1])
  else if ('eval' in s) console.log('eval', s.eval, '=>', JSON.stringify(await page.evaluate(s.eval)))
  else if ('frames' in s) {
    const r = await page.evaluate(ms => new Promise(res => {
      const t = []; let last = performance.now(); const end = last + ms
      const f = now => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else res(t) }
      requestAnimationFrame(f)
    }), s.frames)
    const avg = r.reduce((a, b) => a + b, 0) / r.length
    console.log(`frames: ${r.length} in ${s.frames}ms, avg ${avg.toFixed(1)}ms, worst ${Math.max(...r).toFixed(1)}ms (SwiftShader: relative only)`)
  } else if ('burst' in s) {
    const [name, count, gap] = s.burst
    for (let i = 0; i < count; i++) { await shot(`${name}-${i}`); await sleep(gap) }
  } else if ('until' in s || 'settle' in s) {
    const f0 = await page.evaluate('window.__urja ? window.__urja.store.time.frame : 0').catch(() => 0)
    const expr = 'until' in s ? s.until : SETTLE(f0)
    const limit = s.timeout || s.settle || 20000; const t0 = Date.now(); let ok = false
    while (Date.now() - t0 < limit) { ok = await page.evaluate(expr).catch(() => false); if (ok) break; await sleep(150) }
    if (ok && s.strict && !('until' in s)) {
      // strict: the wall at rest and the camera's matrix unchanged across ≥ 8 app frames
      const snap = `(() => { const st = window.__urja.store; return { f: st.time.frame, m: Array.from(st.cam.viewProj).join(','), still: !st.wall.moving } })()`
      let a = await page.evaluate(snap); ok = false
      while (Date.now() - t0 < limit) {
        await sleep(150)
        const b = await page.evaluate(snap)
        if (b.m !== a.m || !b.still) { a = b; continue }
        if (b.f - a.f >= 8) { ok = true; break }
      }
    }
    console.log('until', 'until' in s ? s.until : s.strict ? 'SETTLE strict' : 'SETTLE', ok ? 'ok' : 'TIMEOUT', `${Date.now() - t0}ms`)
  } else console.log('unknown step', JSON.stringify(s))
}
if (problems.length) console.log('CONSOLE PROBLEMS:\n' + [...new Set(problems)].slice(0, 40).join('\n'))
else console.log('console clean')
await browser.close()
