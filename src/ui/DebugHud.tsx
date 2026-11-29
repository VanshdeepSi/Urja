// ?debug HUD: fps (ticker and render), draw calls, triangles, tier, DPR, s, mode, plus an s scrubber and tier
// buttons. Updated 4× a second from a 'dom' system by writing textContent (no React state per frame).
import { useEffect, useRef } from 'react'
import { store, type Tier } from '../core/store'
import { addSystem, hasSystem } from '../core/loop'
import { goto } from '../core/scroll'
import { forceTier } from '../core/quality'
import { gfx } from '../gl/bus'

export function DebugHud() {
  const out = useRef<HTMLPreElement>(null)
  const range = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let acc = 0, ticks = 0, renders = gfx.renders
    return addSystem('dom', (_t, dt) => {
      acc += dt; ticks++
      if (acc < .25) return
      const fps = ticks / acc, rfps = (gfx.renders - renders) / acc
      acc = 0; ticks = 0; renders = gfx.renders
      const st = store.stage, q = store.quality, f = store.flags
      if (out.current) out.current.textContent =
        `fps ${fps.toFixed(0)} · gl ${rfps.toFixed(0)}\n` +
        `calls ${gfx.calls} · tris ${gfx.tris}\n` +
        `tier ${q.tier}${q.locked ? ' (locked)' : ''} · dpr ${q.dpr} · msaa ${q.msaa}${q.bloom ? ' · bloom' : ''}\n` +
        `s ${st.s.toFixed(3)} · sD ${st.sDamped.toFixed(3)} · pal ${st.sPal.toFixed(3)}\n` +
        `mode ${st.mode} · rest ${st.rest} · U ${store.view.U}\n` +
        `${f.webgl ? 'webgl' : 'NO webgl'}${f.reduced ? ' · reduced' : ''}${f.snap ? '' : ' · snap 0'}` +
        `${hasSystem('wall') ? '' : ' · NO wall system'}${f.renderActive ? '' : ' · paused'}`
      const r = range.current
      if (r && document.activeElement !== r) r.value = String(Math.min(5, st.s))
    }, 'hud')
  }, [])
  return (
    <div className="debughud" role="region" aria-label="Debug HUD">
      <pre ref={out} />
      <label>s <input ref={range} type="range" min={0} max={5} step={0.001} defaultValue={0}
        onInput={e => goto(Number(e.currentTarget.value))} /></label>
      <div className="debughud__tiers">
        {([0, 1, 2, 3] as Tier[]).map(t => <button key={t} type="button" onClick={() => forceTier(t)}>T{t}</button>)}
      </div>
    </div>
  )
}
