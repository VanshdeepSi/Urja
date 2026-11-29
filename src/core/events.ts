// Rare, discrete events only (never per frame). DESIGN.md §6.3.
//   settle  M1, after the stage comes to rest at an integer s (v = rest)
//   resize  F, after U / view / slots were re-measured (v = U)
//   tier    F, after any quality change: tier, dpr, msaa, bloom (v = tier)
//   ready   F, once the preloader is gone and the page is interactive (v = 0)
//   webgl   F, when WebGL is switched off at runtime (context lost > 2 s, or the 3D crashed) (v = 0)
export type Ev = 'settle' | 'resize' | 'tier' | 'ready' | 'webgl'
const subs = new Map<Ev, Set<(v: number) => void>>()
export const on = (e: Ev, f: (v: number) => void) => {
  if (!subs.has(e)) subs.set(e, new Set())
  subs.get(e)!.add(f)
  return () => { subs.get(e)!.delete(f) }
}
export const emit = (e: Ev, v = 0) => subs.get(e)?.forEach(f => {
  try { f(v) } catch (err) { console.error(`[event ${e} handler crashed]`, err) }
})
