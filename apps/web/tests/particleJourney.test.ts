import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Rig, RELEASE } from '../redesign/rig.ts'
import { threadedView } from '../redesign/particleView.ts'
import type { Draw, Reply } from '../redesign/particleWorker.ts'

test('each athlete keeps a continuous outline through the gesture and back',()=>{
  const rig=new Rig()
  for(let era=0;era<5;era++){
    const cloud=readFileSync(new URL(`../redesign/media/embers${era}.bin`,import.meta.url))
    assert.equal(cloud.length,31000*8)
    const rim=cloud.subarray(25600*8)
    for(const t of [0,.22,.43,.5,RELEASE,.7,.92,1,.43,0]){
      rig.update(era,t)
      // Apply the shader's two-joint blend, then rasterise just the rim
      // at roughly the scale of the smallest phone layout.
      const cells=new Map<number,number>()
      for(let offset=0;offset<rim.length;offset+=8){
        assert.equal(rim[offset+4],128,'rim must stay on the silhouette plane')
        const x=rim.readInt16LE(offset)/20600,y=rim.readInt16LE(offset+2)/20600
        const parent=rim[offset+6]>>4,child=rim[offset+6]&15,w=rim[offset+7]/255
        const px=(1-w)*rig.x(parent,x,y)+w*rig.x(child,x,y)
        const py=(1-w)*rig.y(parent,x,y)+w*rig.y(child,x,y)
        const cell=Math.round(px*100)+512*Math.round(py*100)
        cells.set(cell,(cells.get(cell)??0)+1)
      }
      // The clothing seams can be isolated. The hands, feet and head
      // must all remain part of the same eight-connected silhouette.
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
      assert.ok(largest>=.95*rim.length/8,`split outline for scene ${era} at ${t} (${largest} points)`)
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
  let reply:(data:Reply)=>void
  let stopped=false
  class TestWorker {
    onmessage!: (event:{data:Reply})=>void
    constructor(){reply=data=>this.onmessage({data})}
    postMessage(data:Draw|OffscreenCanvas){if(Array.isArray(data))sent.push(data)}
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
})
