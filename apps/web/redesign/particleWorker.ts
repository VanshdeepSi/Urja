import { embers } from './embers'

type Scene = ReturnType<typeof embers>
export type Draw = Parameters<Scene['draw']>
export type Start = { canvas:OffscreenCanvas, mouse:boolean }
export type Reply =
  | { type:'ready', economy:boolean }
  | { type:'frame', rendered:boolean }
  | { type:'refresh'|'lost'|'fallback' }

// Context creation, shader linking, uploads and drawing all stay off the
// main thread. The page still owns the only animation clock.
let scene:Scene|undefined
const reply=(message:Reply)=>self.postMessage(message)
function start({canvas,mouse}:Start){
  scene=embers(canvas,()=>reply({type:'refresh'}),mouse)
  reply({type:'ready',economy:scene.economy})
}
self.onmessage=(event:MessageEvent<Start|Draw>)=>{
  const data=event.data
  if(Array.isArray(data)){
    reply({type:'frame',rendered:scene?.draw(...data)??false})
    return
  }
  data.canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    scene?.dispose()
    scene=undefined
    reply({type:'lost'})
  })
  data.canvas.addEventListener('webglcontextrestored',()=>start(data))
  try{start(data)}catch{reply({type:'fallback'})}
}
