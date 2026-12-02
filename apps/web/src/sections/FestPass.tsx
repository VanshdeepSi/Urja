// M5 · Fest pass — a tactile 3D-tilt specular foil stamp card (DEMO) stamped with the approved Concept 1 URJA logo.
import { useEffect, useId, useRef, useState } from 'react'
import gsap from 'gsap'
import { store } from '../core/store'
import { ERAS } from '../core/content'
import { SectionHead } from './Record'
import { GLYPHS } from '../journey/railGlyphs'

const INK = ['#B5461F', '#3B3FA8', '#1F5FC4', '#9A6A12']
const TILT = [-9, 6, -4, 11]
const KEY = 'urja27.demo.stamps'
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32)

function hashHolder(holder: string): number {
  const clean = (holder.trim() || 'URJA27-GUEST').toUpperCase()
  let h = 2166136261
  for (let i = 0; i < clean.length; i++) h = Math.imul(h ^ clean.charCodeAt(i), 16777619)
  return h >>> 0
}

function passSerial(holder: string): string {
  const num = (hashHolder(holder) % 9000) + 1000
  return `TIET-URJA27-${String(num).padStart(4, '0')}`
}

function barcodeWidths(holder: string): number[] {
  let h = hashHolder(holder) || 13579
  const bars: number[] = []
  for (let i = 0; i < 20; i++) {
    h = Math.imul(h ^ (h >>> 13), 1597334677) >>> 0
    bars.push((h % 3) + 1.5)
  }
  return bars
}

function loadStamps(): boolean[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]')
    return [0, 1, 2, 3].map(i => !!v[i])
  } catch { return [false, false, false, false] }
}

function StampFace({ i, idp }: { i: number; idp: string }) {
  const e = ERAS[i], g = GLYPHS[i]
  return (
    <svg viewBox="0 0 120 120" className="stamp__svg" aria-hidden="true">
      <defs>
        <path id={`${idp}-ring${i}`} d="M60 60m-41 0a41 41 0 1 1 82 0a41 41 0 1 1-82 0" />
        <filter id={`${idp}-ink${i}`} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed={i * 7 + 3} result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.3 1.55" result="m" />
          <feComposite in="SourceGraphic" in2="m" operator="in" result="c" />
          <feTurbulence type="turbulence" baseFrequency=".04" numOctaves="1" seed={i + 1} result="w" />
          <feDisplacementMap in="c" in2="w" scale="2.2" />
        </filter>
      </defs>
      <g filter={`url(#${idp}-ink${i})`} fill="none" stroke="currentColor">
        <circle cx="60" cy="60" r="55" strokeWidth="5" />
        <circle cx="60" cy="60" r="31" strokeWidth="2" />
        <text fill="currentColor" stroke="none" fontFamily="var(--f-display)" fontWeight="800" fontSize="15" letterSpacing="3">
          <textPath href={`#${idp}-ring${i}`} startOffset="2%">{e.name} · {e.subtitle.toUpperCase()} ·</textPath>
        </text>
        <g transform="translate(38 36) scale(.79)" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round">
          <path d={g.outline} />
          {g.marks && <path d={g.marks} />}
        </g>
        <text x="60" y="88" textAnchor="middle" fill="currentColor" stroke="none" fontFamily="var(--f-mono)" fontSize="9" letterSpacing="1.5">0{e.n} / 04</text>
      </g>
    </svg>
  )
}

export function FestPass() {
  const [name, setName] = useState('')
  const [stamps, setStamps] = useState<boolean[]>([false, false, false, false])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [storyBusy, setStoryBusy] = useState(false)
  const nameId = useId()
  const idp = useId().replace(/:/g, '')
  const card = useRef<HTMLDivElement>(null)
  const slots = useRef<(HTMLButtonElement | null)[]>([])
  const tool = useRef<HTMLDivElement>(null)
  const animating = useRef(false)

  useEffect(() => { setStamps(loadStamps()) }, [])
  const persist = (s: boolean[]) => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* demo only */ } }
  const count = stamps.filter(Boolean).length
  const full = count === 4

  const onCardMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = card.current
    if (!el || store.flags.reduced || e.pointerType !== 'mouse') return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    el.style.setProperty('--rx', `${((0.5 - y) * 7).toFixed(2)}deg`)
    el.style.setProperty('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`)
    el.style.setProperty('--fx', `${(x * 100).toFixed(1)}%`)
    el.style.setProperty('--fy', `${(y * 100).toFixed(1)}%`)
    el.classList.add('is-tilted')
  }
  const onCardLeave = () => {
    const el = card.current
    if (!el) return
    el.classList.remove('is-tilted')
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
  }

  const stamp = (i: number) => {
    if (stamps[i] || animating.current) return
    const next = stamps.slice(); next[i] = true
    const slot = slots.current[i], cardEl = card.current, t = tool.current
    const commit = () => {
      setStamps(next); persist(next)
      const left = next.filter(v => !v).length
      setNote(left ? `${ERAS[i].name} stamped · ${left} to go` : 'Card full · the goodie is yours (demo)')
    }
    if (!slot || !cardEl || !t || store.flags.reduced) { commit(); return }
    animating.current = true
    const ink = slot.querySelector<HTMLElement>('.stamp__ink')
    const cr = cardEl.getBoundingClientRect(), sr = slot.getBoundingClientRect()
    const x = sr.left - cr.left + sr.width / 2, y = sr.top - cr.top + sr.height / 2
    t.style.setProperty('--ink', INK[i])
    t.style.setProperty('--d', `${(sr.width * .92).toFixed(1)}px`)
    const tl = gsap.timeline({ onComplete: () => { animating.current = false } })
    const cx = innerWidth / 2 - cr.left, cy = innerHeight / 2 - cr.top
    tl.set(t, { x: cx, y: cy, yPercent: -50, xPercent: -50, opacity: 0, rotation: -18, scale: 2.1 })
      .to(t, { opacity: 1, scale: 1.75, rotation: -10, duration: .22, ease: 'power2.out' })
      .to(t, { x, y: y - 70, rotation: TILT[i] - 4, scale: 1.12, duration: .5, ease: 'power3.inOut' })
      .to(t, { y, rotation: TILT[i], scale: 1, duration: .13, ease: 'power4.in' })
      .add(() => {
        commit()
        if (ink) gsap.fromTo(ink, { scale: 1.22, opacity: 0 }, { scale: 1, opacity: 1, duration: .5, ease: 'elastic.out(1, .45)' })
        gsap.fromTo(cardEl, { y: 0, rotation: 0 }, { keyframes: [{ y: 5, rotation: .5, duration: .05 }, { y: -2, rotation: -.25, duration: .07 }, { y: 0, rotation: 0, duration: .25, ease: 'power2.out' }] })
        const flecks = slot.querySelectorAll<HTMLElement>('.stamp__fleck')
        flecks.forEach((f, k) => {
          const a = (k / flecks.length) * Math.PI * 2 + i, d = 46 + (k % 3) * 14
          gsap.fromTo(f, { x: 0, y: 0, scale: 1, opacity: .9 }, { x: Math.cos(a) * d, y: Math.sin(a) * d, scale: .3, opacity: 0, duration: .55, ease: 'power3.out' })
        })
      })
      .to(t, { scale: .94, duration: .08, ease: 'power1.out' })
      .to(t, { y: y - 90, rotation: TILT[i] + 6, scale: 1.15, duration: .2, ease: 'power2.out', delay: .1 })
      .to(t, { x: cx, y: cy, rotation: -14, scale: 1.8, opacity: 0, duration: .45, ease: 'power3.in' })
  }
  const stampNext = () => { const i = stamps.findIndex(v => !v); if (i >= 0) stamp(i) }
  const reset = () => { const s = [false, false, false, false]; setStamps(s); persist(s); setNote('Card cleared on this device') }

  const download = async () => {
    if (busy) return
    setBusy(true)
    try {
      const blob = await renderStampPng(name.trim(), stamps, idp)
      const url = URL.createObjectURL(blob), a = document.createElement('a')
      a.href = url; a.download = `urja-2027-stamp-card-${slug(name) || 'demo'}.png`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 15000)
      setNote('Downloaded your card · a demo, not a ticket')
    } catch { setNote('Could not make the PNG in this browser. Try again.') }
    finally { setBusy(false) }
  }

  const downloadStory = async () => {
    if (storyBusy) return
    setStoryBusy(true)
    try {
      const blob = await renderStoryPng(name.trim(), stamps, idp)
      const url = URL.createObjectURL(blob), a = document.createElement('a')
      a.href = url; a.download = `urja-2027-story-${slug(name) || 'demo'}.png`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 15000)
      setNote('Downloaded 9:16 Instagram Story card · a demo, not a ticket')
    } catch { setNote('Could not make the Story PNG in this browser. Try again.') }
    finally { setStoryBusy(false) }
  }

  const shown = name.trim()
  const serial = passSerial(shown)
  const bars = barcodeWidths(shown)
  return (
    <section id="pass" className="sec sec--pass" aria-labelledby="pass-h">
      <div className="sec__in pass">
        <div className="pass__copy">
          <SectionHead id="pass-h" lines={['Collect', 'all four.']}
            lede="Every era you live at the fest earns a stamp. Fill the card and the URJA wristband goodie is yours." />
          <div className="pass__form">
            <label className="field" htmlFor={nameId}>
              <span className="seg__label">Name on the card</span>
              <input id={nameId} className="field__input" type="text" value={name} maxLength={24} autoComplete="name"
                spellCheck={false} placeholder="Your name" onChange={e => setName(e.target.value)} />
            </label>
            <div className="pass__actions">
              <button type="button" className="btn btn--accent" onClick={stampNext} disabled={full}>
                <span className="roll-lbl">
                  <span>{full ? 'Card full' : `Stamp ${ERAS[stamps.findIndex(v => !v)]?.name ?? ''}`}</span>
                  <span aria-hidden="true">{full ? 'Card full' : `Stamp ${ERAS[stamps.findIndex(v => !v)]?.name ?? ''}`}</span>
                </span>
              </button>
              <button type="button" className="btn btn--ghost" onClick={download} aria-busy={busy}>
                Download PNG<span className="btn__arrow" aria-hidden="true">↓</span>
              </button>
              <button type="button" className="btn btn--ghost" onClick={downloadStory} aria-busy={storyBusy}>
                Download 9:16 Story<span className="btn__arrow" aria-hidden="true">↓</span>
              </button>
              {count > 0 && <button type="button" className="pass__reset" onClick={reset}>Reset</button>}
            </div>
            <p className="pass__note" role="status">{note || 'Demo · stamps are saved on this device only.'}</p>
          </div>
        </div>

        <div className="pass__stage">
          <div
            className={'scard' + (full ? ' is-full' : '')}
            ref={card}
            onPointerMove={onCardMove}
            onPointerLeave={onCardLeave}
          >
            <div className="scard__foil" aria-hidden="true" />
            <div className="scard__stub" aria-hidden="true"><span>Admit one · all eras</span></div>
            <div className="scard__body">
              <header className="scard__head">
                <span className="scard__brand">
                  <img className="scard__logo" src="/images/urja-logo-dark.png" width={520} height={210} alt="URJA" loading="lazy" decoding="async" />
                  <span>2027</span>
                </span>
                <span className="scard__kind">Fest pass · Sample demo</span>
              </header>
              <div className="scard__name">
                <span className="scard__k">Holder</span>
                <span className={'scard__v' + (shown ? '' : ' is-empty')}>{shown || 'Your name'}</span>
              </div>
              <div className="scard__grid" role="group" aria-label={`Era stamps, ${count} of 4`}>
                {ERAS.map((e, i) => (
                  <button key={e.id} type="button" ref={el => { slots.current[i] = el }}
                    className={'stamp' + (stamps[i] ? ' is-on' : '')} onClick={() => stamp(i)}
                    aria-pressed={stamps[i]} aria-label={stamps[i] ? `${e.name} stamped` : `Stamp ${e.name}`}>
                    <span className="stamp__slot" aria-hidden="true"><span>0{e.n}</span>{e.name}</span>
                    <span className="stamp__ink" style={{ color: INK[i], rotate: `${TILT[i]}deg` }}><StampFace i={i} idp={idp} /></span>
                    {Array.from({ length: 7 }, (_, k) => <span key={k} className="stamp__fleck" style={{ background: INK[i] }} aria-hidden="true" />)}
                  </button>
                ))}
              </div>
              <footer className="scard__foot">
                <div className="scard__foot-l">
                  <span className="scard__progress" aria-hidden="true">{[0, 1, 2, 3].map(k => <i key={k} className={stamps[k] ? 'on' : ''} />)}</span>
                  <span>{full ? 'Goodie unlocked · URJA wristband' : `${4 - count} more for the goodie`}</span>
                </div>
                <div className="scard__cred" aria-label={`Pass credential ${serial}`}>
                  <svg className="scard__barcode" viewBox="0 0 92 20" aria-hidden="true">
                    {bars.reduce<{ x: number; nodes: React.JSX.Element[] }>((acc, w, idx) => {
                      acc.nodes.push(<rect key={idx} x={acc.x} y="0" width={w} height="20" fill="currentColor" />)
                      acc.x += w + (idx % 2 === 0 ? 1.8 : 2.6)
                      return acc
                    }, { x: 0, nodes: [] }).nodes}
                  </svg>
                  <span className="scard__serial">{serial}</span>
                </div>
              </footer>
            </div>
            <div className="scard__done" aria-hidden="true">Complete</div>
            <div className="scard__tool" ref={tool} aria-hidden="true"><span className="scard__handle" /><span className="scard__rubber" /></div>
          </div>
          <p className="pass__hint">Move pointer to inspect foil · Tap a slot to stamp it</p>
        </div>
      </div>
    </section>
  )
}

/** Draws the horizontal stamp pass card inside `(ox, oy)` scaled uniformly from 1440×840 coordinates. */
async function drawPassCard(
  g: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  cw: number,
  ch: number,
  name: string,
  stamps: boolean[],
  idp: string,
) {
  const s = cw / 1440
  const serial = passSerial(name)
  const bars = barcodeWidths(name)

  g.save()
  g.translate(ox, oy)
  g.scale(s, s)

  // the torn, aged paper stock (the same SVG the card on the page wears)
  const stock = new Image()
  stock.src = '/fest-paper.svg'
  await stock.decode().catch(() => undefined)
  if (stock.complete && stock.naturalWidth > 0) g.drawImage(stock, 0, 0, 1440, 840)
  else { g.fillStyle = '#F0E3C6'; g.fillRect(0, 0, 1440, 840) }
  g.strokeStyle = 'rgba(17,22,15,.3)'; g.setLineDash([3, 9]); g.lineWidth = 3
  g.beginPath(); g.moveTo(180, 24); g.lineTo(180, 816); g.stroke(); g.setLineDash([])

  const logoImg = new Image()
  logoImg.src = '/images/urja-logo-dark.png'
  await logoImg.decode().catch(() => undefined)
  if (logoImg.complete && logoImg.naturalWidth > 0) {
    g.drawImage(logoImg, 236, 42, 164, 66)
    g.fillStyle = '#11160F'; g.font = '800 32px "Barlow Condensed"'; g.fillText('2027', 410, 96)
  } else {
    g.fillStyle = '#11160F'; g.font = '800 54px "Barlow Condensed"'; g.fillText('URJA 2027', 240, 96)
  }
  g.fillStyle = '#11160F'
  g.font = '500 22px "IBM Plex Mono"'; g.fillText('FEST PASS · STAMP CARD · DEMO, NOT A TICKET', 240, 144)
  g.font = '800 72px "Barlow Condensed"'; g.fillText((name || 'YOUR NAME').toUpperCase(), 240, 236)

  // Barcode + credential serial on pass footer
  g.fillStyle = '#11160F'
  let bx = 1040
  for (let i = 0; i < bars.length; i++) {
    const bw = bars[i] * 3.1
    g.fillRect(bx, 734, bw, 36)
    bx += bw + (i % 2 === 0 ? 5.2 : 7.5)
  }
  g.font = '500 20px "IBM Plex Mono"'
  g.fillText(serial, 1040, 796)
  g.fillStyle = 'rgba(17,22,15,0.68)'
  g.fillText(stamps.every(Boolean) ? 'GOODIE UNLOCKED · URJA WRISTBAND' : `${4 - stamps.filter(Boolean).length} MORE FOR GOODIE`, 240, 788)

  const svgs = document.querySelectorAll<SVGSVGElement>('.stamp__ink svg')
  for (let i = 0; i < 4; i++) {
    const cx = 340 + i * 300, cy = 530
    g.strokeStyle = 'rgba(17,22,15,.25)'; g.setLineDash([10, 8]); g.lineWidth = 3
    g.beginPath(); g.arc(cx, cy, 120, 0, Math.PI * 2); g.stroke(); g.setLineDash([])
    g.fillStyle = 'rgba(17,22,15,.35)'; g.font = '700 26px "Barlow Condensed"'; g.textAlign = 'center'
    g.fillText(ERAS[i].name, cx, cy + 8); g.textAlign = 'start'
    const svg = svgs[i]
    if (!stamps[i] || !svg) continue
    const clone = svg.cloneNode(true) as SVGSVGElement
    clone.setAttribute('width', '260'); clone.setAttribute('height', '260'); clone.setAttribute('color', INK[i])
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.innerHTML = clone.innerHTML.replaceAll('var(--f-display)', 'Barlow Condensed').replaceAll('var(--f-mono)', 'IBM Plex Mono').replaceAll(idp, 'p')
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone))
    const img = new Image(); img.src = url
    await img.decode().catch(() => undefined)
    g.save(); g.translate(cx, cy); g.rotate(TILT[i] * Math.PI / 180); g.globalAlpha = .9
    try { g.drawImage(img, -130, -130, 260, 260) } catch { /* fallback if font fails */ }
    g.restore()
  }
  g.restore()
  void ch
}

/** Renders the card (with the Concept 1 dark-ink URJA logo + inked stamps) to a 1600×1000 PNG. */
async function renderStampPng(name: string, stamps: boolean[], idp: string): Promise<Blob> {
  const W = 1600, H = 1000, c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!
  await document.fonts.ready
  g.fillStyle = '#141210'; g.fillRect(0, 0, W, H)
  await drawPassCard(g, 80, 80, W - 160, H - 160, name, stamps, idp)
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'))
}

/** Renders the stamped Fest Pass centered on a 1080×1920 9:16 dark Instagram Story canvas. */
async function renderStoryPng(name: string, stamps: boolean[], idp: string): Promise<Blob> {
  const W = 1080, H = 1920, c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!
  await document.fonts.ready

  g.fillStyle = '#0B0908'
  g.fillRect(0, 0, W, H)

  // Subtle multi-era ambient glow behind the pass card
  const glowA = g.createRadialGradient(340, 860, 40, 340, 860, 560)
  glowA.addColorStop(0, 'rgba(217,115,59,0.22)')
  glowA.addColorStop(0.55, 'rgba(124,127,230,0.12)')
  glowA.addColorStop(1, 'rgba(11,9,8,0)')
  g.fillStyle = glowA
  g.fillRect(0, 0, W, H)

  const glowB = g.createRadialGradient(780, 1080, 40, 780, 1080, 520)
  glowB.addColorStop(0, 'rgba(227,172,79,0.18)')
  glowB.addColorStop(1, 'rgba(11,9,8,0)')
  g.fillStyle = glowB
  g.fillRect(0, 0, W, H)

  g.textAlign = 'center'
  g.fillStyle = '#F3EADB'
  g.font = '800 84px "Barlow Condensed"'
  g.fillText('COLLECT ALL FOUR.', W / 2, 470)
  g.fillStyle = 'rgba(243,234,219,0.8)'
  g.font = 'italic 400 44px "Instrument Serif"'
  g.fillText('My URJA 2027 fest pass', W / 2, 536)
  g.textAlign = 'start'

  const cardW = 940, cardH = (840 / 1440) * cardW
  await drawPassCard(g, (W - cardW) / 2, (H - cardH) / 2 + 20, cardW, cardH, name, stamps, idp)

  // Bottom 4-era bar + TIET Patiala signature
  const barW = 420, barX = (W - barW) / 2, barY = 1520
  const cols = ['#D9733B', '#7C7FE6', '#5B9BF2', '#E3AC4F']
  cols.forEach((col, i) => {
    g.fillStyle = col
    g.fillRect(barX + (barW / 4) * i, barY, barW / 4 - 4, 6)
  })
  g.textAlign = 'center'
  g.fillStyle = 'rgba(243,234,219,0.86)'
  g.font = 'italic 400 40px "Instrument Serif"'
  g.fillText('Thapar Institute, Patiala', W / 2, barY + 70)
  g.textAlign = 'start'

  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'))
}
