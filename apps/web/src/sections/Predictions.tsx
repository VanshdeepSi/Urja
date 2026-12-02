// M5 · Predictions (DESIGN.md §7) — a DEMO: nothing is submitted, picks are saved on this device only.
// - Rules chips WINNER +10 · MARGIN +15 · VERIFIED CHECK-IN +5 (content.ts RULES), marked Demo; each chip lights as
//   its pick is made, and the Odometer (0–30, UI spring wheels) shows what the picks are worth.
// - Picks: fixture (the hockey semifinal, or the live kabaddi game in play), winner, margin 1 / 2 / 3 / 4+ (Segmented,
//   Flip thumbs) and a check-in switch (knob on the UI spring). Save → localStorage ("demo, not submitted"); Clear.
// - Hand-off: the match desk's Predict calls predictFixture('hockey'): the fixture is preselected at once, the page
//   travels here, focus lands on that fixture's radio, and the card pulses on arrival.
import React, { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { store } from '../core/store'
import { FIXTURES, LIVE, RULES } from '../core/content'
import { SPRING } from '../core/motion'
import { clamp01 } from '../core/math'
import { SectionHead } from './Record'
import { Segmented } from './Segmented'
import { Odometer, DomSpring } from './Odometer'
import { travelToId } from '../chrome/Header'

export type FixtureId = 'hockey' | 'kabaddi'
type Margin = '1' | '2' | '3' | '4+'
interface Pick { fixture: FixtureId; winner: string | null; margin: Margin | null; checkin: boolean }
interface Saved extends Pick { points: number; savedAt: string; demo: true; submitted: false }

const HOCKEY = FIXTURES.today.find(f => f.predict) ?? FIXTURES.today[0]
const PICKABLE: Record<FixtureId, { home: string; away: string; title: string; sub: string; unit: string; split: [number, number] }> = {
  hockey: { home: HOCKEY.home ?? 'Home', away: HOCKEY.away ?? 'Away', title: `${HOCKEY.home} vs ${HOCKEY.away}`,
    sub: `${HOCKEY.sport} · ${HOCKEY.time}`, unit: 'goals', split: [64, 36] },
  kabaddi: { home: LIVE.home, away: LIVE.away, title: `${LIVE.home} vs ${LIVE.away}`,
    sub: `Kabaddi · Live ${LIVE.score[0]}–${LIVE.score[1]}`, unit: 'points', split: [58, 42] },
}
const MARGINS: Margin[] = ['1', '2', '3', '4+']
const MAX = RULES.winner + RULES.margin + RULES.checkin
const KEY = 'urja27.demo.pick'
const EMPTY: Pick = { fixture: 'hockey', winner: null, margin: null, checkin: false }

const pointsOf = (p: Pick) => (p.winner ? RULES.winner : 0) + (p.margin ? RULES.margin : 0) + (p.checkin ? RULES.checkin : 0)
const same = (a: Pick, b: Pick) => a.fixture === b.fixture && a.winner === b.winner && a.margin === b.margin && a.checkin === b.checkin
const describe = (p: Pick) => {
  const f = PICKABLE[p.fixture]
  const parts = [p.winner ? `${p.winner}${p.margin ? ` by ${p.margin}` : ''}` : null, p.checkin ? 'check-in' : null]
  return `${f.title}: ${parts.filter(Boolean).join(' · ') || 'no picks'}`
}

function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const o = JSON.parse(raw) as Partial<Saved>
    if (o.fixture !== 'hockey' && o.fixture !== 'kabaddi') return null
    const f = PICKABLE[o.fixture]
    const winner = o.winner === f.home || o.winner === f.away ? o.winner : null
    const margin = MARGINS.includes(o.margin as Margin) ? (o.margin as Margin) : null
    const p: Pick = { fixture: o.fixture, winner, margin, checkin: !!o.checkin }
    return { ...p, points: pointsOf(p), savedAt: String(o.savedAt ?? ''), demo: true, submitted: false }
  } catch { return null }
}

// ---- hand-off from the match desk ------------------------------------------------------------------------------
const bridge: { select: ((id: FixtureId) => void) | null; arrive: (() => void) | null } = { select: null, arrive: null }
/** Preselect a fixture and travel to the predictions (focus follows once the selection is committed). */
export function predictFixture(id: FixtureId) {
  bridge.select?.(id)
  travelToId('predict', { focus: false, onDone: () => bridge.arrive?.() })
}

export function Predictions() {
  const [pick, setPick] = useState<Pick>(EMPTY)
  const [saved, setSaved] = useState<Saved | null>(null)
  const [status, setStatus] = useState<{ text: string; tone: 'ok' | 'warn' | 'info' } | null>(null)
  const card = useRef<HTMLFormElement>(null)
  const knob = useRef<HTMLSpanElement>(null)
  const knobSp = useRef<DomSpring | null>(null)
  const pulseSp = useRef<DomSpring | null>(null)
  const fixtureFocus = useRef<{ focus: () => void } | null>(null)
  const winnerFocus = useRef<{ focus: () => void } | null>(null)
  const wantFocus = useRef(false)
  const swId = useId()
  const pickRef = useRef(pick)
  pickRef.current = pick
  const f = PICKABLE[pick.fixture]
  const points = pointsOf(pick)

  // restore the saved demo pick
  useEffect(() => {
    const s = load()
    if (!s) return
    setSaved(s)
    setPick({ fixture: s.fixture, winner: s.winner, margin: s.margin, checkin: s.checkin })
    setStatus({ text: 'Your saved pick is back · demo, not submitted', tone: 'info' })
  }, [])

  // check-in knob + arrival pulse springs
  useEffect(() => {
    knobSp.current = new DomSpring(SPRING.UI, 0, x => { if (knob.current) knob.current.style.setProperty('--k', x.toFixed(3)) }, 2e-3)
    pulseSp.current = new DomSpring(SPRING.SCROLL, 0, x => { card.current?.style.setProperty('--pulse', clamp01(x).toFixed(3)) }, 2e-3)
    bridge.select = id => {
      wantFocus.current = true
      setPick(p => (p.fixture === id ? { ...p } : { ...p, fixture: id, winner: null }))
      setStatus({ text: `${PICKABLE[id].title} preselected from the match desk`, tone: 'info' })
    }
    bridge.arrive = () => { const s = pulseSp.current; if (s && !store.flags.reduced) { s.set(1); s.to(0) } }
    const m5 = window.__urja && (window.__urja.m5 ??= {})
    if (m5) m5.predictions = () => ({ ...pickRef.current, points: pointsOf(pickRef.current), saved: load() })
    return () => { knobSp.current?.stop(); pulseSp.current?.stop(); bridge.select = null; bridge.arrive = null }
  }, [])

  useEffect(() => { knobSp.current?.to(pick.checkin ? 1 : 0) }, [pick.checkin])
  useEffect(() => {
    if (!wantFocus.current) return
    wantFocus.current = false
    fixtureFocus.current?.focus()
  }, [pick])

  const set = (patch: Partial<Pick>) => setPick(p => ({ ...p, ...patch }))
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!pick.winner) {
      setStatus({ text: 'Pick a winner first, then save.', tone: 'warn' })
      winnerFocus.current?.focus()
      return
    }
    const rec: Saved = { ...pick, points, savedAt: new Date().toISOString(), demo: true, submitted: false }
    try {
      localStorage.setItem(KEY, JSON.stringify(rec))
      setSaved(rec)
      setStatus({ text: `Saved on this device · ${describe(pick)} · ${points} pts · demo, not submitted`, tone: 'ok' })
    } catch {
      setStatus({ text: 'This browser blocked saving on the device. Nothing was submitted.', tone: 'warn' })
    }
  }
  const clear = () => {
    try { localStorage.removeItem(KEY) } catch { /* nothing stored */ }
    setSaved(null)
    setPick(p => ({ ...p, winner: null, margin: null, checkin: false }))
    setStatus({ text: 'Cleared from this device. Nothing was submitted.', tone: 'info' })
  }
  const changed = saved && !same(saved, pick)

  const pickWinner = (team: string) => set({ winner: team })
  const sides = [f.home, f.away]
  const winnerBtns = useRef<(HTMLButtonElement | null)[]>([])
  winnerFocus.current = { focus: () => winnerBtns.current[Math.max(0, sides.indexOf(pick.winner ?? ''))]?.focus({ preventScroll: true }) }
  const onWinnerKey = (e: React.KeyboardEvent, i: number) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
    e.preventDefault(); e.stopPropagation()
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1 - i
    pickWinner(sides[j]); winnerBtns.current[j]?.focus()
  }
  const tilt = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (store.flags.reduced || e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--tx', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3))
    e.currentTarget.style.setProperty('--ty', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3))
  }
  const untilt = (e: React.PointerEvent<HTMLButtonElement>) => { e.currentTarget.style.setProperty('--tx', '0'); e.currentTarget.style.setProperty('--ty', '0') }
  const meta = pick.fixture === 'hockey' ? `${HOCKEY.sport} · ${HOCKEY.stage} · ${HOCKEY.time}` : `Kabaddi · Live ${LIVE.score[0]}–${LIVE.score[1]}`
  const sideRoles = pick.fixture === 'hockey'
    ? [`Home · ${HOCKEY.venue}`, `Away · Challenger`]
    : [`Home · ${LIVE.venue}`, `Away · Challenger`]
  const baseSplit = f.split
  const lockShift = saved?.fixture === pick.fixture && saved.winner
    ? (saved.winner === f.home ? 2 : -2)
    : 0
  const homeShare = baseSplit[0] + lockShift
  const awayShare = 100 - homeShare

  return (
    <section id="predict" className="sec sec--predict" aria-labelledby="predict-h">
      <div className="pitch" aria-hidden="true">
        <span className="pitch__half" />
        <span className="pitch__box pitch__box--l" />
        <span className="pitch__box pitch__box--r" />
        <span className="pitch__spot" />
      </div>
      <div className="sec__in pv">
        <header className="pv__head">
          <SectionHead id="predict-h" eyebrow={<>Predictions</>} lines={['Back your pick']}
            lede="Call the winner and the margin, then check in at the venue." />
          <Segmented label="Fixture" hideLabel className="seg--tabs" value={pick.fixture} focusRef={fixtureFocus}
            onChange={v => set({ fixture: v, winner: null })}
            options={(Object.keys(PICKABLE) as FixtureId[]).map(id => ({ value: id, label: PICKABLE[id].title, sub: PICKABLE[id].sub }))} />
        </header>

        <div className="pv__trackline" aria-label="Scoring rules (demo)">
          <span className={'pv__step' + (pick.winner ? ' is-on' : '')}><b>01</b> Winner +{RULES.winner}</span>
          <span className="pv__sep" aria-hidden="true">·</span>
          <span className={'pv__step' + (pick.margin ? ' is-on' : '')}><b>02</b> Margin +{RULES.margin}</span>
          <span className="pv__sep" aria-hidden="true">·</span>
          <span className={'pv__step' + (pick.checkin ? ' is-on' : '')}><b>03</b> Check-in +{RULES.checkin}</span>
          <span className="pv__cap">Max {MAX} pts (sample)</span>
        </div>

        <form ref={card} onSubmit={save} aria-label="Your pick (demo)" noValidate className="pv__form">
          <div className={'faceoff' + (pick.winner ? ' has-pick' : '')} role="radiogroup" aria-label={`Winner, plus ${RULES.winner} points`}>
            {sides.map((team, i) => {
              const on = pick.winner === team
              return (
                <button key={team} type="button" role="radio" aria-checked={on} tabIndex={(pick.winner ? on : i === 0) ? 0 : -1}
                  ref={el => { winnerBtns.current[i] = el }}
                  className={'faceoff__side faceoff__side--' + (i ? 'away' : 'home') + (on ? ' is-on' : '')}
                  onClick={() => pickWinner(team)} onKeyDown={e => onWinnerKey(e, i)} onPointerMove={tilt} onPointerLeave={untilt}>
                  <span className="faceoff__k">{sideRoles[i]}</span>
                  <span className="faceoff__name">{team}</span>
                  <span className="faceoff__cta">
                    <span>{on ? 'Backed' : 'Back side'}</span>
                    <b>+{RULES.winner}</b>
                    <i className="faceoff__arr" aria-hidden="true">{on ? '✓' : '→'}</i>
                  </span>
                </button>
              )
            })}
            <div className="faceoff__vs" aria-hidden="true"><span>vs</span><small>{meta}</small></div>
          </div>

          <div className="crowd-split" aria-label={`Crowd split: ${homeShare}% ${f.home}, ${awayShare}% ${f.away}`}>
            <div className="crowd-split__labels">
              <span className="crowd-split__side"><strong>{homeShare}%</strong> {f.home}</span>
              <span className="crowd-split__k">{saved?.fixture === pick.fixture && saved.winner ? 'Consensus updated' : 'Crowd consensus · sample'}</span>
              <span className="crowd-split__side crowd-split__side--r">{f.away} <strong>{awayShare}%</strong></span>
            </div>
            <div className="crowd-split__bar" aria-hidden="true">
              <span className="crowd-split__fill" style={{ width: `${homeShare}%` }} />
            </div>
          </div>

          <div className="slip">
            <div className="slip__cell">
              <Segmented label={<><span className="slip__n">02</span> Win by · {f.unit} <b>+{RULES.margin}</b></>} value={pick.margin} className="seg--digits"
                onChange={v => set({ margin: v })}
                options={MARGINS.map(m => ({ value: m, label: m, aria: `${m === '4+' ? '4 or more' : m} ${m === '1' ? f.unit.replace(/s$/, '') : f.unit}` }))} />
            </div>
            <div className="slip__cell">
              <span className="seg__label" id={swId}><span className="slip__n">03</span> At the venue <b>+{RULES.checkin}</b></span>
              <button type="button" role="switch" aria-checked={pick.checkin} aria-labelledby={swId}
                className={'punch' + (pick.checkin ? ' is-on' : '')} onClick={() => set({ checkin: !pick.checkin })}>
                <span className="punch__hole" ref={knob} />
                <span className="punch__txt">{pick.checkin ? 'Checked in' : 'Punch to check in'}</span>
                <span className="punch__stamp" aria-hidden="true">Verified</span>
              </button>
            </div>
            <div className="slip__cell slip__total">
              <span className="seg__label"><span className="slip__n">04</span> Your card</span>
              <div className="slip__go">
                <div className="slip__score">
                  <Odometer value={points} className="pred__odo" />
                  <span className="pred__of" aria-hidden="true">/ {MAX} pts</span>
                  <p className="sr-only" aria-live="polite">Your picks are worth {points} of {MAX} points.</p>
                </div>
                <div className="slip__actions">
                  <button type="submit" className="btn btn--accent">
                    <span className="roll-lbl">
                      <span>{saved ? 'Update pick' : 'Lock it in'}</span>
                      <span aria-hidden="true">{saved ? 'Update pick' : 'Lock it in'}</span>
                    </span>
                  </button>
                  <button type="button" className="btn btn--ghost" onClick={clear}>Clear</button>
                </div>
              </div>
            </div>
          </div>
          <p className={'pick__status' + (status ? ' is-' + status.tone : '')} role="status">
            {changed ? 'Changed since you saved · Update pick to keep it' : status?.text ?? 'Demo · picks stay on this device, nothing is submitted.'}
          </p>
        </form>
      </div>
    </section>
  )
}
