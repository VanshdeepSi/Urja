// Export the particle renderer's actual resting poses for static browsers.
// Requires a running local redesign and the project's Playwright Chromium.
import { chromium } from 'playwright-core'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdir } from 'node:fs/promises'
const tmp=join(tmpdir(),'urja-studio-27')
await mkdir(tmp,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:1600,height:1000}})
  const url='http://127.0.0.1:5400/render'
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<body style="margin:0"><canvas></canvas></body>'}))
  await page.goto(url)
  await page.evaluate(async()=>{
    const {embers}=await import('/embers.ts')
    window.lit=0
    window.stage=embers(document.querySelector('canvas'),()=>window.lit++)
    for(let i=0;i<5;i++)window.stage.preload(i)
  })
  await page.waitForFunction(()=>window.lit===5)
  for (let i=0;i<5;i++){
    await page.evaluate(index=>{
      const place={x:800,y:500,scale:412}
      window.stage.draw(index,1.2,0,0,0,1600,1000,1,place,place,-350,-350,0,0,true)
    },i)
    await page.screenshot({path:join(tmp,'ignite'+i+'.png'),omitBackground:true})
  }
} finally {
  await browser.close()
}
