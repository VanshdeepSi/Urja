import type { Draw, Reply, Start } from './particleWorker'
import type { embers } from './embers'

export type ParticleView=Pick<ReturnType<typeof embers>,'draw'|'economy'|'dispose'>

export function threadedView(canvas:HTMLCanvasElement,refresh:()=>void,fallback:()=>void,mouse=false):ParticleView {
  const worker=new Worker(new URL('./particleWorker.ts',import.meta.url),{type:'module'})
  let ready=false,economy=false,visible=false,busy=false
  let pending:Draw|undefined
  function send(draw:Draw){
    busy=true
    worker.postMessage(draw)
  }
  worker.onerror=()=>fallback()
  worker.onmessage=({data}:MessageEvent<Reply>)=>{
    if(data.type==='fallback')return fallback()
    if(data.type==='ready'){
      economy=data.economy
      ready=true
    }else if(data.type==='lost'){
      ready=visible=false
      pending=undefined
    }else if(data.type==='frame'){
      busy=false
      if(pending){send(pending);pending=undefined}
      if(visible===data.rendered)return
      visible=data.rendered
    }
    refresh()
  }
  try{
    const surface=canvas.transferControlToOffscreen()
    worker.postMessage({canvas:surface,mouse} satisfies Start,[surface])
  }catch(error){
    worker.terminate()
    throw error
  }
  return {
    get economy(){return economy},
    draw(...draw:Draw){
      // Coalesce missed ticks into the newest pose. A slow GPU must never
      // play back a queue of old scroll positions after a swipe stops.
      if(ready){
        if(busy)pending=draw
        else send(draw)
      }
      return visible
    },
    dispose(){worker.terminate()},
  }
}
