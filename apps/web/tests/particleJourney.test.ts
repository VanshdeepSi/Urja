import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Rig, RELEASE } from '../redesign/rig.ts'
import { threadedView } from '../redesign/particleView.ts'
import { backdropPressure, detail, particleBudget, particleRatio } from '../redesign/particleBudget.ts'
import type { Draw, Reply, Start } from '../redesign/particleWorker.ts'

test('slow compositing needs sustained pressure, not one dropped frame or a suspended tab',()=>{
  const pressure=(times:number[])=>times.reduce(backdropPressure,0)
  assert.equal(pressure([.1,.017,.017,.017,.017]),0)
  assert.equal(pressure([.1,.1,3]),0)
  assert.equal(pressure(Array(30).fill([1/30,1/60,1/60,1/60,1/60]).flat()),0)
  assert.ok(pressure(Array(20).fill([1/30,1/60,1/60]).flat())>=20)
  assert.equal(pressure(Array(5).fill(.12)),20)
})

test('adaptive rendering keeps fine detail at desktop and high-density phone sizes',()=>{
  for(const tier of detail){
    // The 125% desktop capture used to stretch an 894 x 436 bitmap.
    assert.equal(particleRatio(1520,741,1.25,tier),1.25)
    assert.equal(particleRatio(1440,900,1,tier),1)
    assert.equal(particleRatio(1920,1080,1,tier),1)
    assert.ok(particleRatio(390,574,3,tier)>=1.6)
    assert.ok(tier.counts[1]>=18000)
    const ratio=particleRatio(3840,2160,2,tier)
    assert.ok(3840*2160*ratio*ratio<=tier.pixels+1)
  }
})

test('the renderer ignores one-off stalls, sheds sustained load and recovers gradually',()=>{
  const sample=particleBudget(false)
  let t=0
  const tick=(frames:number,step:number)=>{
    let level
    for(let i=0;i<frames;i++)level=sample(t+=step)
    return level
  }
  assert.equal(sample(t),detail[0])
  assert.equal(tick(90,1/120),detail[0])
  assert.equal(tick(1,.05),detail[0])
  assert.equal(tick(70,1/60),detail[0])
  assert.equal(tick(1,3),detail[0]) // e.g. tab was hidden
  assert.equal(tick(24,1/30),detail[1])
  assert.equal(tick(50,1/30),detail[3])
  assert.equal(tick(90,1/60),detail[3])
  assert.equal(tick(540,1/60),detail[2])
  const economy=particleBudget(true)
  for(let i=0;i<1200;i++)assert.equal(economy(i/60),detail[1])
})

test('each particle budget preserves all five gestures and their equipment',()=>{
  for(let era=0;era<5;era++){
    const cloud=readFileSync(new URL(`../redesign/media/embers${era}.bin`,import.meta.url))
    const bones=(count:number)=>{
      const used=new Set<number>()
      for(let i=0;i<count;i++)used.add(cloud[8*i+6]&15)
      return used
    }
    for(const {counts} of detail){
      assert.deepEqual(bones(counts[1]),bones(cloud.length/8))
      assert.ok(counts.every(count=>count>0&&count<=cloud.length/8))
      assert.equal(counts[0]/4096,counts[2]/6240)
    }
  }
})

function athlete(era:number){
  const cloud=readFileSync(new URL(`../redesign/media/embers${era}.bin`,import.meta.url))
  assert.equal(cloud.length,31000*8)
  const points=[]
  for(let offset=0;offset<cloud.length;offset+=8){
    const pair=cloud[offset+6],child=pair&15
    // Only the runner uses joints 8–13 for legs. Vijay's head uses joint 9.
    if(era!==0 && child>=8 && !(era===4 && child===9))continue
    points.push({x:cloud.readInt16LE(offset)/20600,y:cloud.readInt16LE(offset+2)/20600,
      parent:pair>>4,child,w:cloud[offset+7]/255})
  }
  return points
}

test('arm and leg thickness stays close to the original particle poses',()=>{
  // Vertical arm and horizontal leg cross sections in bind-pose coordinates.
  // Each triple is the cut position followed by the two original limits.
  const cuts=[
    [[.35,.696,.832],[-.22,-.294,.044]],
    [[-.30,.248,.36],[-.44,-.186,-.032]],
    [[-.35,-.306,-.18],[-.44,-.056,.118]],
    [[-.35,.11,.212],[-.44,-.2,.024]],
    [[-.55,.534,.66],[-.44,-.77,-.62]],
  ]
  for(const [era,sections] of cuts.entries()){
    const points=athlete(era)
    for(const [axis,[cut,lo,hi]] of sections.entries()){
      const band=points.filter(({x,y})=>Math.abs((axis?y:x)-cut)<.008)
        .map(({x,y})=>axis?x:y).filter(v=>v>lo-.05 && v<hi+.05)
      assert.ok(Math.abs(Math.min(...band)-lo)<.025 && Math.abs(Math.max(...band)-hi)<.025,
        `scene ${era} changed ${axis?'leg':'arm'} dimensions`)
    }
  }
})

test('each particle body stays connected through the gesture and back',()=>{
  const rig=new Rig()
  for(let era=0;era<5;era++){
    const points=athlete(era)
    for(const t of [0,.22,.43,.5,RELEASE,.7,.92,1,.43,0]){
      rig.update(era,t)
      // Apply the shader's two-joint blend and check the whole volume.
      const cells=new Map<number,number>()
      for(const {x,y,parent,child,w} of points){
        const px=(1-w)*rig.x(parent,x,y)+w*rig.x(child,x,y)
        const py=(1-w)*rig.y(parent,x,y)+w*rig.y(child,x,y)
        const cell=Math.round(px*60)+512*Math.round(py*60)
        cells.set(cell,(cells.get(cell)??0)+1)
      }
      // Count eight-connected particles, allowing isolated sparks.
      let largest=0
      for(const start of cells.keys()){
        const stack=[start]
        let size=0
        while(stack.length){
          const cell=stack.pop()!
          const count=cells.get(cell)
          if(!count)continue
          cells.delete(cell)
          size+=count
          for(const step of [-513,-512,-511,-1,1,511,512,513]){
            if(cells.has(cell+step))stack.push(cell+step)
          }
        }
        largest=Math.max(largest,size)
      }
      assert.ok(largest>=.99*points.length,`split body for scene ${era} at ${t} (${largest} points)`)
    }
  }
})

test('Vijay carries one compact javelin, fixed to the throwing hand through release',()=>{
  const cloud=readFileSync(new URL('../redesign/media/embers4.bin',import.meta.url))
  const shaft:number[]=[]
  for(let i=0;i<cloud.length;i+=8){
    if((cloud[i+6]&15)===8)shaft.push(cloud.readInt16LE(i)/20600)
  }
  const tip=Math.min(...shaft),tail=Math.max(...shaft)
  // Allow room on both sides of the grip for the tapered ends and bands.
  assert.ok(tip<-.41 && tail>.92)
  assert.ok(tail-tip<1.7)
  const rig=new Rig()
  for(const t of [0,.2,.42,RELEASE,.85,RELEASE,.12,0]){
    rig.update(4,t)
    const distance=Math.hypot(rig.x(8,.454,.427)-rig.x(7,.454,.427),
                              rig.y(8,.454,.427)-rig.y(7,.454,.427))
    if(t<=RELEASE)assert.ok(distance<1e-6)
    else assert.ok(distance>1)
  }
})

test('a busy particle worker draws the latest swipe position without replaying old frames',t=>{
  const sent:Draw[]=[]
  const starts:Start[]=[]
  let reply:(data:Reply)=>void
  let stopped=false
  class TestWorker {
    onmessage!: (event:{data:Reply})=>void
    constructor(){reply=data=>this.onmessage({data})}
    postMessage(data:Draw|Start){
      if(Array.isArray(data))sent.push(data)
      else starts.push(data)
    }
    terminate(){stopped=true}
  }
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  Object.defineProperty(globalThis,'Worker',{value:TestWorker,configurable:true})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else Reflect.deleteProperty(globalThis,'Worker')
  })
  const canvas={transferControlToOffscreen:()=>({})} as HTMLCanvasElement
  const view=threadedView(canvas,()=>{},()=>assert.fail('unexpected fallback'))
  assert.equal(starts[0].mouse,false)
  const pose={x:100,y:100,scale:100}
  const draw=(chapter:number)=>view.draw(chapter,1,0,0,0,390,740,2,pose,pose,0,0,0,0)
  assert.equal(draw(0),false)
  reply!({type:'ready',economy:true})
  assert.equal(view.economy,true)
  for(const chapter of [0,1,2,3,4])draw(chapter)
  assert.deepEqual(sent.map(args=>args[0]),[0])
  reply!({type:'frame',rendered:true})
  assert.deepEqual(sent.map(args=>args[0]),[0,4])
  reply!({type:'frame',rendered:true})
  assert.equal(draw(3),true)
  reply!({type:'lost'})
  assert.equal(draw(1),false)
  view.dispose()
  assert.ok(stopped)
  const desktop=threadedView(canvas,()=>{},()=>assert.fail('unexpected fallback'),true)
  assert.equal(starts[1].mouse,true)
  desktop.dispose()
})
