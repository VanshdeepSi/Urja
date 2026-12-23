import './intro.css'

// This runs with the small entry module, ahead of React, fonts and WebGL.
function tune(){
  const panel=document.querySelector<HTMLDialogElement>('#preloader')!
  const home=location.pathname==='/' || /^\/journey\/?$/.test(location.pathname)
  const forced=new URLSearchParams(location.search).has('intro')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let returning=false
  if(home)try{
    const ref=document.referrer && new URL(document.referrer)
    const internal=sessionStorage.getItem('urja27.fromPage')==='1' ||
      !!(ref && ref.origin===location.origin && ref.pathname!=='/')
    const nav=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined
    returning=internal && nav?.type!=='reload'
    sessionStorage.removeItem('urja27.fromPage')
  }catch{ /* Storage is optional. */ }
  if(!home || reduced.matches || !panel.showModal || (!forced && (returning || location.hash))){
    panel.remove()
    return
  }

  const logo=panel.querySelector<HTMLImageElement>('img')!
  logo.src='/images/urja27-official-logo.png'
  const clock=panel.querySelector<HTMLElement>('#tv-clock')!
  const label=panel.querySelector<HTMLElement>('#tv-label')!
  const count=panel.querySelector<HTMLElement>('#tv-count')!
  const status=panel.querySelector<HTMLElement>('#tv-status')!
  const meter=panel.querySelector<HTMLElement>('.tv-ticks i')!
  const progress=panel.querySelector('progress')!
  const start=performance.now()
  let readyAt=Infinity, lockedAt=Infinity, shown=-1, frame=0
  let resolve!:()=>void
  const finished=new Promise<void>(done=>{resolve=done})
  function close(){
    if(!panel.isConnected)return
    cancelAnimationFrame(frame)
    reduced.removeEventListener('change',close)
    if(panel.open)panel.close()
    panel.remove()
    resolve()
  }
  panel.addEventListener('submit',event=>{event.preventDefault();close()})
  panel.addEventListener('cancel',event=>{event.preventDefault();close()})
  panel.addEventListener('close',close,{once:true})
  reduced.addEventListener('change',close)
  panel.showModal()
  panel.focus({preventScroll:true})

  // The set recedes while its crest lands exactly over the cover artwork.
  function reveal(){
    panel.classList.add('on-air')
    const target=document.querySelector<HTMLElement>('.opening-crest')?.getBoundingClientRect()
    const from=logo.getBoundingClientRect()
    if(target?.width && from.width){
      const x=target.left-from.left,y=target.top-from.top
      logo.animate([{transform:'none'},{transform:'translate('+x+'px,'+y+'px) scale('+target.width/from.width+')'}],
        {duration:580,easing:'cubic-bezier(.65,0,.16,1)',fill:'forwards'})
    }
    window.setTimeout(close,600)
  }
  function tick(now:number){
    if(!panel.open)return
    const elapsed=Math.max(0,now-start)
    const frames=Math.floor(elapsed/40)
    const pad=(n:number)=>String(n%60).padStart(2,'0')
    const time='00:'+pad(Math.floor(frames/1500))+':'+pad(Math.floor(frames/25))+':'+pad(frames%25)
    if(clock.textContent!==time)clock.textContent=time
    // The last ten ticks require the first usable frame and registered fonts.
    const lock=Math.max(start+1050,readyAt+160)
    const value=Math.floor(Math.min(90,elapsed/10)+10*Math.max(0,Math.min(1,1-(lock-now)/160)))
    if(value!==shown){
      shown=value
      progress.value=value
      count.textContent=String(value).padStart(3,'0')
      meter.style.transform='scaleX('+value/100+')'
      const signal=value===100?'Locked':value>=45?'Fair':'Weak'
      if(status.textContent!==signal)status.textContent=signal
      if(value===100){
        lockedAt=now
        panel.classList.add('locked')
        label.textContent='Channel locked'
      }
    }
    // Even a slow graphics driver should leave time to read the lock.
    if(now>=lockedAt+340)reveal()
    else frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
  return {
    get covering(){return panel.open && !panel.classList.contains('on-air')},
    async finish(){
      if(!panel.open)return
      const images=document.querySelectorAll<HTMLImageElement>('.landscape:first-child,.opening-crest,.embers-still')
      const decoded=Promise.allSettled([...images].map(img=>img.decode()))
      await Promise.race([decoded,finished,new Promise(r=>setTimeout(r,1800))])
      readyAt=performance.now()
      await finished
    },
    close,
  }
}

const screen=tune()
export const intro={
  get covering(){return !!screen?.covering},
  async finish(){await screen?.finish()},
  fail(){
    screen?.close()
    const retry=document.createElement('a')
    retry.href=location.href
    retry.textContent='URJA couldn’t load. Try again'
    document.getElementById('root')!.replaceChildren(retry)
  },
}
