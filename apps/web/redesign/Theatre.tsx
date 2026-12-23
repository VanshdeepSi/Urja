import { useLayoutEffect, useRef } from 'react'
import { addSystem } from '../src/core/loop'
import { store } from '../src/core/store'
import { clamp, clamp01, smoothstep } from '../src/core/math'
import { refreshLiveLayers } from '../src/gl/bus'
import { params } from '../src/core/params'
import { BACKDROP_URLS } from '../src/gl/StageBackdrops'
import type { Frame,embers } from './embers'

const names = ['start','aadi','virasat','udaan','vijay']
const stills = import.meta.glob<string>('./media/figure*.webp',{eager:true,query:'?url',import:'default'})
const poster=(i:number)=>stills['./media/figure'+i+'.webp']
const shift=(x:number,y:number)=>'translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)'

// Anchor the photo to the mouth of its goal (44%, 74% in the 1920×1080
// plate). The shot and camera use this same point, including after rotation.
function pitch(w:number,h:number,tall:boolean,cam:number){
  const x=w*(tall?.147:.328-.02*cam)
  const y=h*(tall?.736:.709)
  const width=(tall?Math.min(2.54*w,Math.max(1.65*w,h*1.07)):Math.max(w*1.26,h*16/9))*(1+.08*cam)
  return {x,y,width}
}

// The silhouettes have different bounds. Fit each against the copy column,
// rail and baseline in CSS pixels before allocating the drawing buffer.
function frame(i:number,u:number,w:number,h:number,tall:boolean):Frame{
  const follow=smoothstep(.03,.805,u)
  const push=smoothstep(.28,.71,u)
  const landscape=h<=560
  if(i===1){
    // The temple's paving starts at 81% of the image. Keep the archer
    // and tripod on the same slab as the camera pushes in (feet at -.95).
    const scale=tall ? Math.min(w*.37,h*.208)*(1+.012*follow)
      : Math.min(w*.217,h*.353)*(landscape?.89:1)*(1+.033*follow)
    const ground=tall ? .902-.023*u : .858
    return {scale,x:w*(tall?.622+.011*push:.711+.009*follow),y:h*ground-.95*scale}
  }
  if(i===2){
    const scale=tall?Math.min(w*.334,h*.255)*(1-.084*follow)
      :Math.min(w*.216,h*.469)*(landscape?.89:1)*(1+.038*follow)
    const x=w*(tall?.595+.014*push:.668+.031*follow)
    const y=tall?h*(.769-.03*follow):Math.max(.579*h,.754*h-.466*scale)-.026*h*push
    const net=pitch(w,h,tall,u)
    return {x,y,scale,goal:{x:(net.x-x)/scale,y:(y-net.y)/scale}}
  }
  const fit=(x:number,y:number,sw:number,sh:number,zoom:number)=>({
    x:w*x,y:h*y,scale:Math.min(w*sw,h*sh)*(landscape&&!tall?.89:1)*(1+zoom*follow)
  })
  if(i===0)return tall
    ? fit(.492+.011*push,.704-.164*follow,.4,.21,.042)
    : fit(.671-.109*follow,.523+.018*push,.203,.382,.073)
  if(i===3)return tall
    ? fit(.492+.026*push,.711-.11*follow,.386,.224,-.046)
    : fit(.644+.013*follow,.531+.043*push,.214,.406,.032)
  return tall
    ? fit(.408+.019*push,.706-.11*follow,.363,.213,-.037)
    : fit(.622-.005*follow,.527+.045*push,.223,.377,-.086)
}

function stage(root:HTMLElement){
  const scenery=Array.from(root.querySelectorAll<HTMLImageElement>('.landscape'))
  const img=root.querySelector<HTMLImageElement>('.embers-still')!
  const canvas=root.querySelector('canvas')!
  const flare=root.querySelector<HTMLElement>('.aura')!
  const contact=root.querySelector<HTMLElement>('.target-shadow')!
  const crest=document.querySelector<HTMLElement>('.hdr__bar .hdr__logo')!
  const brand=crest.parentElement!
  const slot=document.querySelector<HTMLElement>('.jr-cover__logo-slot')!
  const sticky=document.querySelector<HTMLElement>('.stage__sticky')!
  const chapters=[...sticky.querySelectorAll<HTMLElement>('.jr-ch')]
  const mark=crest.cloneNode(true) as HTMLElement
  mark.className='opening-crest'
  mark.removeAttribute('style')
  flare.after(mark)
  let w=0,h=0,dx=0,dy=0,ratio=1,tall=false
  let disposed=false,requested=false,asleep=false,reduced=false,lost=false
  let previous=-1,previousRaw=-1,last=0,seconds=1.2,slotIndex=0,showingCanvas=false
  let mx=-1000,my=-1000,aimX=0,aimY=0,pan=0,tilt=0
  let view:ReturnType<typeof embers>|undefined
  const fine=matchMedia('(hover:hover) and (pointer:fine)')
  function measure(){
    w=root.clientWidth
    h=root.clientHeight
    tall=w/h<.94||(w<=767&&w<=h)
    const start=slot.getBoundingClientRect(),end=brand.getBoundingClientRect()
    dx=start.left-end.left
    dy=start.top-sticky.getBoundingClientRect().top-end.top
    ratio=start.width/end.width
    mark.style.width=end.width+'px'
    mark.style.left=end.left+'px'
    mark.style.top=end.top+'px'
    previous=-1
  }
  measure()
  const observer=new ResizeObserver(measure)
  for(const el of [root,slot.parentElement!,brand])observer.observe(el)

  function move(e:PointerEvent){
    if(!fine.matches||reduced||asleep||e.pointerType==='touch')return
    mx=e.clientX
    my=e.clientY
    aimX=mx/w*2-1
    aimY=1-my/h*2
  }
  function reset(){aimX=aimY=0;mx=my=-1000}
  function restored(){
    view?.dispose()
    view=undefined
    requested=false
    lost=false
    previous=-1
  }
  function suspend(e:Event){
    e.preventDefault()
    lost=true
    previous=-1
  }
  async function initialise(){
    requested=true
    try{
      const {embers}=await import('./embers')
      if(disposed)return
      view=embers(canvas,()=>{previous=-1})
      previous=-1
    }catch(e){
      console.warn('Using the still version of the athletes',e)
    }
  }

  function update(){
    const raw=store.stage.sRaw
    if(document.hidden||!store.flags.renderActive||raw>=5){
      if(!asleep){
        root.style.opacity='0'
        root.style.visibility='hidden'
        crest.style.removeProperty('--follow')
        asleep=true
        previous=-1
        reset()
      }
      return
    }
    if(asleep)root.style.visibility=''
    asleep=false
    if(reduced!==store.flags.reduced){
      reduced=store.flags.reduced
      previous=-1
      reset()
    }
    if(!requested&&!params.nowebgl&&!reduced)void initialise()
    // A whole-pixel scroll can settle just short of an integer stop.
    // Resolve the new rig and backdrop together, even at e.g. 2.9998.
    const held=clamp(store.stage.sHeld,0,5)
    const s=reduced?Math.min(4,Math.round(raw)):Math.abs(held-Math.round(held))<.001?Math.round(held):held
    const changed=previous!==s||(raw>4&&previousRaw!==raw)
    const now=performance.now(),dt=Math.min(124,now-last)
    const live=view&&!reduced&&!lost
    const minInterval=view?.economy?82:fine.matches?31:54
    if(!changed&&(!live||dt<minInterval))return
    seconds+=dt*.001
    last=now
    pan+=(aimX-pan)*(1-Math.exp(-dt/197))
    tilt+=(aimY-tilt)*(1-Math.exp(-dt/197))
    const i=Math.min(4,Math.floor(s))
    const j=Math.min(i+1,4)
    const local=s-i
    const travel=i===4?0:smoothstep(.49,.981,local)
    const index=travel>.5?j:i
    const u=reduced?0:clamp01(local/(i===4?.705:.686))
    const exit=smoothstep(4.586,4.986,raw)
    const a=frame(i,u,w,h,tall),b=frame(j,0,w,h,tall)
    const x=a.x+(b.x-a.x)*travel,y=a.y+(b.y-a.y)*travel
    if(changed){
      if(root.dataset.scene!==names[index])root.dataset.scene=names[index]
      root.style.opacity=String(1-exit)
      previous=s
      previousRaw=raw
      if(i===1||j===1){
        const target=i===1?a:b
        contact.style.width=.68*target.scale+'px'
        contact.style.transform=shift(target.x-1.396*target.scale,target.y+.943*target.scale)+' translate(-50%,-50%)'
        contact.style.opacity=String(smoothstep(.65,1,i===1?1-travel:travel))
      }else contact.style.opacity='0'
      for(let k=0;k<5;k++){
        if(k>0)chapters[k-1].style.setProperty('--enter',String(reduced?1:smoothstep(k-.299,k-.064,s)*(k===4?1-smoothstep(4.07,4.36,raw):1)))
        const scene=scenery[k]
        if(Math.abs(index-k)<=1&&!scene.hasAttribute('src'))scene.src=BACKDROP_URLS[k]
        scene.style.display=k===i||(k===j&&travel>0)?'block':'none'
        if(k!==i&&k!==j)continue
        const enter=k===j&&j!==i
        const cam=enter?1-travel:u
        scene.style.opacity=String(enter?travel:1-smoothstep(.65,1,travel))
        if(k===2){
          const net=pitch(w,h,tall,cam)
          scene.style.transform=shift(net.x-.44*net.width,net.y-.74*net.width*9/16)+' scale('+net.width/w+')'
          continue
        }
        const zoom=1+.111*cam
        scene.style.transform=shift(cam*(enter?.024:-.019)*w,tall?-.023*h*cam:0)+' scale('+zoom+')'
      }
      const dim=Math.min(h*.94,tall?w*1.29:w*.63)
      flare.style.width=dim+'px'
      flare.style.transform=shift(x-dim/2,y-dim/2)
      flare.style.opacity=String(.64+.24*Math.sin(u*Math.PI)+.22*Math.sin(travel*Math.PI))
      const remain=reduced?Number(s===0):1-smoothstep(tall?.36:.45,tall?.66:.794,s)
      mark.style.visibility=remain>0?'visible':'hidden'
      if(remain>0){
        const drift=tall?smoothstep(.19,.432,s):0
        const transform=shift((dx-drift*w*.051)*remain,(dy+drift*h*.036)*remain)+' scale('+(1+(ratio*(1-drift*.18)-1)*remain)+')'
        crest.style.setProperty('--follow',transform)
        mark.style.transform=transform
      }else crest.style.removeProperty('--follow')
    }
    const maxPixels=view?.economy?1150000:tall?1430000:2290000
    const dpr=Math.min(devicePixelRatio,tall?2:1.55,Math.sqrt(maxPixels/(w*h)))
    const rendered=!!(live&&view?.draw(i,seconds,u,travel,exit,w,h,dpr,a,b,mx,my,pan,tilt))
    if(rendered!==showingCanvas){
      showingCanvas=rendered
      canvas.style.visibility=rendered?'visible':'hidden'
      img.style.display=rendered?'none':'block'
    }
    if(!rendered){
      if(index!==slotIndex){
        img.src=poster(index)
        slotIndex=index
      }
      const pos=index===i?a:b
      const unit=pos.scale/412
      img.style.width=1600*unit+'px'
      img.style.transform=shift(pos.x-800*unit,pos.y-500*unit)
      img.style.opacity=String(1-.988*Math.sin(travel*Math.PI))
    }
  }
  update()
  const off=addSystem('dom',update,'cinema')
  document.addEventListener('visibilitychange',update)
  window.addEventListener('pointermove',move)
  document.addEventListener('pointerleave',reset)
  canvas.addEventListener('webglcontextlost',suspend)
  canvas.addEventListener('webglcontextrestored',restored)
  return ()=>{
    disposed=true
    off()
    document.removeEventListener('visibilitychange',update)
    window.removeEventListener('pointermove',move)
    document.removeEventListener('pointerleave',reset)
    canvas.removeEventListener('webglcontextlost',suspend)
    canvas.removeEventListener('webglcontextrestored',restored)
    observer.disconnect()
    view?.dispose()
    mark.remove()
    crest.style.removeProperty('--follow')
  }
}

export default function Theatre(){
  const root=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    refreshLiveLayers()
    return stage(root.current!)
  },[])
  return <div className="gl theatre" aria-hidden="true" ref={root}>
    {BACKDROP_URLS.map((src,i)=><img key={src} src={i===0?src:undefined} className="landscape" alt="" fetchPriority={i===0?'high':'low'}/>)}
    <div className="shade"/>
    <div className="target-shadow"/>
    <div className="aura"/>
    <img className="embers-still" src={poster(0)} fetchPriority="high" alt=""/>
    <canvas width={0} height={0}/>
  </div>
}
