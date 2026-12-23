import { vertex,fragment } from './light.glsl'
import { Rig } from './rig'
import { detail, particleBudget, particleRatio } from './particleBudget'
const clouds=import.meta.glob<string>('./media/embers*.bin',{query:'?url',eager:true,import:'default'})
export type Frame={x:number,y:number,scale:number,goal?:{x:number,y:number}}
export function embers(canvas:HTMLCanvasElement|OffscreenCanvas,refresh:()=>void,mouse=false){
  const ctx=canvas.getContext('webgl2',{antialias:false,alpha:true,depth:false,stencil:false,powerPreference:'low-power'})
  if(!ctx)throw Error('No WebGL2 context')
  const gl=ctx
  function compile(type:number,source:string){
    const shader=gl.createShader(type)!
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)!)
    return shader
  }
  const program=gl.createProgram()!
  for(const stage of [compile(gl.VERTEX_SHADER,vertex(mouse)),compile(gl.FRAGMENT_SHADER,fragment)]){
    gl.attachShader(program,stage)
    gl.deleteShader(stage)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)!)
  gl.useProgram(program)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE,gl.ONE)
  const uniform=(name:string)=>gl.getUniformLocation(program,name)
  const inputs={view:uniform('viewport'),time:uniform('time'),action:uniform('action'),travel:uniform('travel'),
    exit:uniform('exitMix'),chapter:uniform('chapter'),cursor:uniform('cursor'),look:uniform('look'),
    pass:uniform('pass'),density:uniform('density'),a:uniform('frameA'),b:uniform('frameB'),still:uniform('still'),
    radiance:uniform('radiance'),pointScale:uniform('pointScale')}
  const joints=uniform('joints[0]')
  const rig=new Rig()
  const buffers:WebGLBuffer[]=[]
  let bound=-1,boundNext=-1
  const pending=new Set<number>()
  let disposed=false
  function preload(i:number){
    if(i<0||i>4||buffers[i]||pending.has(i)||disposed)return
    pending.add(i)
    fetch(clouds['./media/embers'+i+'.bin']).then(r=>r.arrayBuffer()).then(data=>{
      if(disposed)return
      if(data.byteLength!==248000)throw Error('Invalid athlete data')
      const buffer=gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
      buffers[i]=buffer
      refresh()
    }).catch(e=>console.warn('Using particle still',e))
  }
  function bind(slot:number,buffer:WebGLBuffer){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.enableVertexAttribArray(slot)
    gl.enableVertexAttribArray(slot+1)
    gl.vertexAttribPointer(slot,2,gl.SHORT,false,8,0)
    gl.vertexAttribPointer(slot+1,4,gl.UNSIGNED_BYTE,false,8,4)
  }
  const info=gl.getExtension('WEBGL_debug_renderer_info')
  const economy=navigator.hardwareConcurrency<=4||!!(info&&/SwiftShader|llvmpipe|Software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))
  const budget=particleBudget(economy)
  return {
    preload,economy,
    draw(i:number,t:number,u:number,mix:number,exit:number,w:number,h:number,dpr:number,a:Frame,b:Frame,mx:number,my:number,dx:number,dy:number,still=false,inset=0){
      preload(i)
      if(!buffers[i])return false
      const next=Math.min(i+1,4)
      preload(next)
      if(mix>.01&&!buffers[next])return false
      // WebGL works up from the bottom. Clip unused space at the top
      // without changing the full-viewport coordinates of a joint or cursor.
      const tier=still?detail[0]:budget(t)
      const {counts}=tier
      if(!still)dpr=particleRatio(w,h-inset,dpr,tier)
      const W=Math.round(w*dpr),H=Math.round((h-inset)*dpr)
      if(canvas.width!==W||canvas.height!==H){
        canvas.width=W
        canvas.height=H
        gl.viewport(0,0,W,H)
      }
      gl.clear(gl.COLOR_BUFFER_BIT)
      const dest=buffers[next]?next:i
      if(i!==bound){bind(0,buffers[i]);bound=i}
      if(dest!==boundNext){bind(2,buffers[dest]);boundNext=dest}
      if(rig.update(i,u,a.goal))gl.uniform4fv(joints,rig.joints)
      gl.uniform1i(inputs.chapter,i)
      gl.uniform1f(inputs.action,u)
      gl.uniform1f(inputs.travel,mix)
      gl.uniform1f(inputs.time,t)
      gl.uniform1f(inputs.exit,exit)
      gl.uniform1f(inputs.still,Number(still))
      gl.uniform2f(inputs.view,W,H)
      if(mouse){
        gl.uniform2f(inputs.cursor,mx*dpr,(h-my)*dpr)
        gl.uniform2f(inputs.look,dx,dy)
      }
      gl.uniform3f(inputs.a,a.x*dpr,(h-a.y)*dpr,a.scale*dpr)
      gl.uniform3f(inputs.b,b.x*dpr,(h-b.y)*dpr,b.scale*dpr)
      gl.uniform1f(inputs.density,w<620?.85:1.)
      // Keep the body filled and the halo bright as the sample count drops.
      // The shader applies a softer gain to sparse wind streaks.
      gl.uniform1f(inputs.radiance,detail[0].counts[0]/counts[0])
      gl.uniform1f(inputs.pointScale,Math.sqrt(detail[0].counts[1]/counts[1]))
      for(let layer=0;layer<counts.length;layer++){
        gl.uniform1i(inputs.pass,layer)
        gl.drawArrays(gl.POINTS,0,counts[layer])
      }
      return true
    },
    dispose(){
      disposed=true
      for(const buffer of buffers)if(buffer)gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    }
  }
}
