// Register your interest for URJA 2027. Registration itself opens when the dates are announced, so this is a
// four-step flow whose result stays on the visitor's device (localStorage); nothing is sent, and the copy says so.
//   1 Details   2 Sports (+ Mid Match Madness add-ons, ?sport=<id> preselects)   3 Review   4 Done (a pass that
//   prints out of a slot; Download as PNG via canvas; Edit).
// Steps slide in the direction of travel (Web Animations API) while the stage animates its height; the progress bar
// fills; focus moves to each step's heading. Reduced motion: instant swaps, no print animation.
import { Account } from '../Account'
import { getSession, onSession, syncDevice } from '../auth'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { PageHero } from '../PageHero'
import { FEST, SPORTS, photo } from '../data'
import './register.css'

type Thapar = '' | 'yes' | 'no'
interface Data { name: string; thapar: Thapar; college: string; email: string; phone: string; sports: string[]; madness: string[] }
interface Saved extends Data { id: string; savedAt: string }
const EMPTY: Data = { name: '', thapar: '', college: '', email: '', phone: '', sports: [], madness: [] }
const KEY = 'urja2027:interest', DRAFT = 'urja2027:interest-draft'
const STEPS = ['Your details', 'Pick sports', 'Review', 'Done'] as const
const NOTE = 'Saved on this device. Sign in with Google to save it to your URJA account too.'

const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : null } catch { return null } }
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }
const drop = (k: string) => { try { localStorage.removeItem(k) } catch { /* storage unavailable */ } }
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const mkey = (sport: string, name: string) => `${sport}:${name}`
const sportName = (id: string) => SPORTS.find(s => s.id === id)?.name ?? id

/** Sanitises whatever was stored (older shapes, hand edits) into a valid Data. */
function clean(d: Partial<Data> | null): Data {
  if (!d || typeof d !== 'object') return { ...EMPTY }
  const str = (v: unknown) => typeof v === 'string' ? v : ''
  const sports = Array.isArray(d.sports) ? d.sports.filter(id => SPORTS.some(s => s.id === id)) : []
  const madness = Array.isArray(d.madness) ? d.madness.filter(m => typeof m === 'string' && sports.includes(m.split(':')[0])) : []
  return { name: str(d.name), thapar: d.thapar === 'yes' || d.thapar === 'no' ? d.thapar : '', college: str(d.college), email: str(d.email),
    phone: str(d.phone), sports, madness }
}

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
const passId = (d: Data) => 'UJ27-' + hash(d.email.toLowerCase().trim() + '|' + d.name.trim()).toString(36).toUpperCase().padStart(6, '0').slice(-6)
/** Deterministic barcode bar widths (1-3) from the pass id. */
function bars(id: string) { let h = hash(id); return Array.from({ length: 34 }, () => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return 1 + (h % 3) }) }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
type Errs = Partial<Record<'name' | 'thapar' | 'college' | 'email' | 'phone' | 'sports', string>>
function errsFor(step: number, d: Data): Errs {
  if (step === 0) {
    const e: Errs = {}
    if (d.name.trim().length < 2) e.name = 'Enter your full name.'
    if (!d.thapar) e.thapar = 'Choose one.'
    if (d.college.trim().length < 2) e.college = 'Enter your college or institute.'
    if (!EMAIL_RE.test(d.email.trim())) e.email = d.email.trim() ? 'That email address doesn’t look right.' : 'Enter your email address.'
    if (!/^(\+?91)?[6-9]\d{9}$/.test(d.phone.replace(/[\s()-]/g, ''))) e.phone = d.phone.trim() ? 'Enter a 10-digit Indian mobile number.' : 'Enter your mobile number.'
    return e
  }
  if (step === 1) return d.sports.length ? {} : { sports: 'Pick at least one sport.' }
  return {}
}

export default function Register() {
  const uid = useId()
  const init = useMemo(() => {
    const saved = read<Saved>(KEY)
    const data = clean(read<Data>(DRAFT) ?? saved)
    const want = new URLSearchParams(location.search).get('sport')
    const pre = SPORTS.find(s => s.id === want)?.id
    if (pre && !data.sports.includes(pre)) data.sports = [...data.sports, pre]
    const step = pre ? (Object.keys(errsFor(0, data)).length ? 0 : 1) : saved ? 3 : 0
    return { data, saved: saved ? { ...clean(saved), id: String(saved.id ?? passId(clean(saved))), savedAt: String(saved.savedAt ?? '') } : null, step, pre }
  }, [])
  const [d, setD] = useState<Data>(init.data)
  const [saved, setSaved] = useState<Saved | null>(init.saved)
  const [step, setStep] = useState(init.step)
  const [tried, setTried] = useState<boolean[]>([false, false, false])
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [storageOk, setStorageOk] = useState(true)
  const [signedIn, setSignedIn] = useState(() => !!getSession())
  const [synced, setSynced] = useState(false)
  useEffect(() => onSession(x => { setSignedIn(!!x); if (x) void syncDevice().then(() => setSynced(true)) }), [])
  const busy = useRef(false)
  const stage = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  // Keep a draft as they type, so a reload never loses their answers.
  useEffect(() => { if (step < 3) setStorageOk(write(DRAFT, d)) }, [d, step])

  const errs = errsFor(step, d)
  const showErr = (k: keyof Errs) => (tried[step] || touched[k]) ? errs[k] : undefined

  const focusHead = () => {
    const h = panel.current?.querySelector<HTMLElement>('[data-step-h]')
    h?.focus({ preventScroll: true })
    const top = stage.current?.closest('.rg-card')?.getBoundingClientRect().top ?? 0
    if (top < 0 || top > innerHeight * .5) stage.current?.closest('.rg-card')?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' })
  }

  const go = async (n: number) => {
    if (busy.current || n === step) return
    busy.current = true
    const dir = n > step ? 1 : -1
    const st = stage.current, el = panel.current
    if (!reduced() && st && el) {
      const h0 = st.offsetHeight
      await el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * 56}px)` }],
        { duration: 200, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).finished
      flushSync(() => setStep(n))
      const h1 = st.offsetHeight
      st.animate([{ height: `${h0}px` }, { height: `${h1}px` }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' })
      panel.current?.animate([{ opacity: 0, transform: `translateX(${dir * 72}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 620, easing: 'cubic-bezier(.16,1,.3,1)' })
    } else flushSync(() => setStep(n))
    focusHead()
    busy.current = false
  }

  const next = () => {
    if (Object.keys(errs).length) {
      flushSync(() => setTried(t => t.map((v, i) => i === step ? true : v)))
      panel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    if (step === 2) {
      const rec: Saved = { ...d, name: d.name.trim(), college: d.college.trim(), email: d.email.trim(), phone: d.phone.trim(), id: passId(d), savedAt: new Date().toISOString() }
      const ok = write(KEY, rec); setStorageOk(ok)
      drop(DRAFT); setSaved(rec)
      if (getSession()) void syncDevice().then(() => setSynced(true))
    }
    void go(step + 1)
  }
  const clearAll = async () => {
    if (!confirm('Remove your saved details from this device?')) return
    drop(KEY); drop(DRAFT)
    await go(0)
    setSaved(null); setD({ ...EMPTY }); setTried([false, false, false]); setTouched({})
  }

  const set = <K extends keyof Data>(k: K, v: Data[K]) => setD(x => ({ ...x, [k]: v }))
  const toggleSport = (id: string) => setD(x => x.sports.includes(id)
    ? { ...x, sports: x.sports.filter(s => s !== id), madness: x.madness.filter(m => !m.startsWith(id + ':')) }
    : { ...x, sports: [...x.sports, id] })
  const toggleMad = (k: string) => setD(x => ({ ...x, madness: x.madness.includes(k) ? x.madness.filter(m => m !== k) : [...x.madness, k] }))

  const field = (k: 'name' | 'college' | 'email' | 'phone') => ({
    name: k, value: d[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value),
    onBlur: () => setTouched(t => ({ ...t, [k]: true })),
    'aria-invalid': showErr(k) ? true : undefined,
    'aria-describedby': [showErr(k) ? `${uid}-${k}-err` : '', k === 'phone' || k === 'college' ? `${uid}-${k}-hint` : ''].filter(Boolean).join(' ') || undefined,
  })
  const err = (k: keyof Errs) => <p id={`${uid}-${k}-err`} className="rg-err" aria-live="polite">{showErr(k) ?? ''}</p>
  const progress = step / (STEPS.length - 1)
  const nMad = d.madness.length
  const withMad = SPORTS.filter(s => d.sports.includes(s.id) && s.madness.length > 0)

  return (
    <>
      <PageHero eyebrow="URJA 2027 · Register" title={['Register', 'your interest']} photos={[22, 2]}
        lede="Registration for URJA 2027 opens when the dates are announced. Pick your sports now and keep your entry ready on this device for day one.">
      </PageHero>

      <section className="sect rg" aria-label="Register your interest">
        <div className="wrap rg__grid">
          <div className="rg-card">
            <ol className="rg-steps" aria-label="Progress">
              {STEPS.map((s, i) => {
                const done = i < step, cur = i === step
                const can = done && step < 3
                const inner = <><span className="rg-steps__n" aria-hidden="true">{done ? <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> : i + 1}</span>
                  <span className="rg-steps__l">{s}</span></>
                return (
                  <li key={s} className={'rg-steps__i' + (done ? ' is-done' : '') + (cur ? ' is-cur' : '')} aria-current={cur ? 'step' : undefined}>
                    {can ? <button type="button" className="rg-steps__b" onClick={() => go(i)} aria-label={`Back to step ${i + 1}: ${s}`}>{inner}</button>
                      : <span className="rg-steps__b">{inner}<span className="rg-sr">{done ? ' (complete)' : ''}</span></span>}
                  </li>
                )
              })}
              <li className="rg-steps__bar" aria-hidden="true"><span style={{ transform: `scaleX(${progress})` }} /></li>
            </ol>
            <p className="rg-sr" aria-live="polite">Step {step + 1} of {STEPS.length}: {STEPS[step]}</p>

            <div ref={stage} className="rg-stage">
              <div ref={panel} key={step} className="rg-panel">
                {step === 0 && (
                  <div className="rg-step">
                    <StepHead n={1} title="Your details" sub="Who’s playing? We’ll use this to fill your registration when it opens." />
                    <div className="rg-fields">
                      <div className={'rg-field rg-field--wide' + (showErr('name') ? ' is-bad' : '')}>
                        <label htmlFor={`${uid}-name`}>Full name</label>
                        <input id={`${uid}-name`} aria-label="Full name" {...field('name')} type="text" autoComplete="name" />
                        {err('name')}
                      </div>
                      <fieldset className={'rg-field rg-field--wide rg-seg' + (showErr('thapar') ? ' is-bad' : '')}>
                        <legend>Are you a Thapar Institute student?</legend>
                        <div className="rg-seg__row">
                          {([['yes', 'Yes, I study at Thapar'], ['no', 'No, another college']] as const).map(([v, l]) => (
                            <label key={v} className="rg-seg__opt">
                              <input type="radio" name="thapar" value={v} checked={d.thapar === v}
                                aria-invalid={showErr('thapar') ? true : undefined} aria-describedby={showErr('thapar') ? `${uid}-thapar-err` : undefined}
                                onChange={() => setD(x => ({ ...x, thapar: v,
                                  college: v === 'yes' ? FEST.host : x.college === FEST.host ? '' : x.college }))} />
                              <span>{l}</span>
                            </label>
                          ))}
                        </div>
                        {err('thapar')}
                      </fieldset>
                      <div className={'rg-field rg-field--wide' + (showErr('college') ? ' is-bad' : '')}>
                        <label htmlFor={`${uid}-college`}>College / institute</label>
                        <input id={`${uid}-college`} aria-label="College or institute" {...field('college')} type="text" autoComplete="organization" />
                        <p id={`${uid}-college-hint`} className="rg-hint">{d.thapar === 'yes' ? 'Filled in for you. Bring your college ID to every match.' : 'As on your college ID card.'}</p>
                        {err('college')}
                      </div>
                      <div className={'rg-field' + (showErr('email') ? ' is-bad' : '')}>
                        <label htmlFor={`${uid}-email`}>Email</label>
                        <input id={`${uid}-email`} aria-label="Email" {...field('email')} type="email" autoComplete="email" inputMode="email" />
                        {err('email')}
                      </div>
                      <div className={'rg-field' + (showErr('phone') ? ' is-bad' : '')}>
                        <label htmlFor={`${uid}-phone`}>Mobile</label>
                        <input id={`${uid}-phone`} aria-label="Mobile" {...field('phone')} type="tel" autoComplete="tel" inputMode="tel" placeholder="98765 43210" />
                        <p id={`${uid}-phone-hint`} className="rg-hint">10 digits, +91 optional.</p>
                        {err('phone')}
                      </div>
                    </div>
                  </div>
                )}

                {step === 1 && (
                  <div className="rg-step">
                    <StepHead n={2} title="Pick your sports" sub="Tap to select. Sports with Mid Match Madness show their skill challenges as optional add-ons." />
                    <div className="rg-tally" aria-live="polite">
                      <b>{d.sports.length}</b> {d.sports.length === 1 ? 'sport' : 'sports'}{nMad > 0 && <> · <b>{nMad}</b> add-on{nMad > 1 ? 's' : ''}</>}
                    </div>
                    {err('sports')}
                    <div className="rg-sports" role="group" aria-label="Sports" aria-describedby={showErr('sports') ? `${uid}-sports-err` : undefined}>
                      {SPORTS.map((s, i) => {
                        const on = d.sports.includes(s.id)
                        return (
                          <div key={s.id} className={'rg-sport' + (on ? ' is-on' : '')} style={{ '--i': i } as React.CSSProperties}>
                            <button type="button" className="rg-sport__btn" aria-pressed={on} onClick={() => toggleSport(s.id)}
                              aria-invalid={showErr('sports') && i === 0 ? true : undefined}>
                              <span className="rg-sport__img" aria-hidden="true">
                                {s.photo ? <img src={photo(s.photo, 'sm')} width={128} height={128} alt="" loading="lazy" decoding="async" />
                                  : <span className="rg-sport__art">{s.name.split(' ').map(w => w[0]).join('')}</span>}
                              </span>
                              <span className="rg-sport__check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
                              <span className="rg-sport__txt">
                                <span className="rg-sport__name">{s.name}</span>
                                <span className="rg-sport__meta">{s.kind}</span>
                              </span>
                            </button>
                          </div>
                        )
                      })}
                    </div>
                    <div className="rg-mmm">
                      <div className="rg-mmm__head">
                        <h3 className="rg-mmm__h">Mid Match Madness</h3>
                        <p className="rg-mmm__p">Optional skill challenges held between matches. Add any that tempt you.</p>
                      </div>
                      {withMad.length === 0 && <p className="rg-mmm__empty">Pick a sport above to see its challenges.{d.sports.includes('athletics') && d.sports.length === 1 ? ' Athletics has none.' : ''}</p>}
                      <ul className="rg-mmm__list">
                        {withMad.map(s => (
                          <li key={s.id} className="rg-mmm__row">
                            <span className="rg-mmm__sport">{s.name}</span>
                            <span className="rg-chips">
                              {s.madness.map(m => {
                                const k = mkey(s.id, m.name), mon = d.madness.includes(k)
                                return (
                                  <button key={k} type="button" className={'rg-chip' + (mon ? ' is-on' : '')} aria-pressed={mon} onClick={() => toggleMad(k)}
                                    aria-label={`${m.name}, ${s.name} add-on`} title={m.tagline}>
                                    <span className="rg-chip__plus" aria-hidden="true"><i /><i /></span>
                                    <span className="rg-chip__t">{m.name}<small>{m.tagline}</small></span>
                                  </button>
                                )
                              })}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="rg-step">
                    <StepHead n={3} title="Review" sub="Check everything. Saving keeps it on this device only." />
                    <div className="rg-review">
                      <section className="rg-rev" aria-labelledby={`${uid}-rv1`}>
                        <div className="rg-rev__head"><h4 id={`${uid}-rv1`}>Details</h4>
                          <button type="button" className="rg-link" onClick={() => go(0)}>Edit<span className="rg-sr"> details</span></button></div>
                        <dl className="rg-dl">
                          <div><dt>Name</dt><dd>{d.name}</dd></div>
                          <div><dt>College</dt><dd>{d.college}</dd></div>
                          <div><dt>Thapar student</dt><dd>{d.thapar === 'yes' ? 'Yes' : 'No'}</dd></div>
                          <div><dt>Email</dt><dd>{d.email}</dd></div>
                          <div><dt>Mobile</dt><dd>{d.phone}</dd></div>
                        </dl>
                      </section>
                      <section className="rg-rev" aria-labelledby={`${uid}-rv2`}>
                        <div className="rg-rev__head"><h4 id={`${uid}-rv2`}>Sports</h4>
                          <button type="button" className="rg-link" onClick={() => go(1)}>Edit<span className="rg-sr"> sports</span></button></div>
                        <ul className="rg-revsports">
                          {d.sports.map(id => {
                            const adds = d.madness.filter(m => m.startsWith(id + ':')).map(m => m.split(':')[1])
                            return <li key={id}><span className="rg-revsports__n">{sportName(id)}</span>
                              {adds.length > 0 && <span className="rg-revsports__a">+ {adds.join(', ')}</span>}</li>
                          })}
                        </ul>
                      </section>
                    </div>
                  </div>
                )}

                {step === 3 && saved && (
                  <div className="rg-step rg-done">
                    <StepHead n={4} title={`All set, ${saved.name.split(' ')[0]}`} sub="Your interest pass is saved on this device. It is not a ticket; registration opens when the dates are announced." />
                    <Pass rec={saved} />
                    <div className={'rg-acct' + (signedIn ? ' is-in' : '')}>
                      {signedIn
                        ? <p>{synced ? 'Saved to your URJA account. You’ll find it on any device you sign in on.' : 'Saving to your URJA account…'}</p>
                        : <><p><b>Keep it in your account.</b> Sign in with Google and this registration is saved to URJA, not just this device.</p><Account /></>}
                    </div>
                    <div className="rg-done__acts">
                      <DownloadBtn rec={saved} />
                      <button type="button" className="rg-btn rg-btn--ghost" onClick={() => go(0)}>Edit</button>
                      <a className="rg-btn rg-btn--ghost" href="/events">See the events</a>
                      <button type="button" className="rg-link rg-link--dim" onClick={clearAll}>Remove from this device</button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="rg-foot">
              <p className="rg-note"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
                {storageOk ? NOTE : 'Your browser is blocking storage, so this can’t be saved on this device. Nothing is sent either way.'}</p>
              {step < 3 && (
                <div className="rg-nav">
                  {step > 0 && <button type="button" className="rg-btn rg-btn--ghost" onClick={() => go(step - 1)}><span aria-hidden="true">←</span> Back</button>}
                  <button type="button" className="rg-btn rg-btn--accent" onClick={next}>
                    {step === 2 ? 'Save my interest' : 'Next'} <span aria-hidden="true">→</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <aside className="rg-aside" aria-label="How this works">
            <ol className="rg-how">
              <li><b>Leave your details and sports.</b> Takes a minute. Came from a sport on the Events page? It’s already picked.</li>
              <li><b>Saved locally, or synced on sign-in.</b> Stored on this device by default; sign in with Google if you want it synced across devices.</li>
              <li><b>Registration opens with the dates.</b> Eligibility, fees and documents for URJA 2027 will be published then.</li>
            </ol>
            {init.pre && step < 3 && <p className="rg-pre">Preselected from your link: <b>{sportName(init.pre)}</b></p>}
            <a className="rg-aside__link" href="/faq">Read the FAQs <span aria-hidden="true">→</span></a>
            <a className="rg-aside__link" href="/contact">Questions? Contact the team <span aria-hidden="true">→</span></a>
          </aside>
        </div>
      </section>
    </>
  )
}

function StepHead({ n, title, sub }: { n: number; title: string; sub: string }) {
  return (
    <div className="rg-head">
      <p className="rg-head__k">Step {n} / 4</p>
      <h2 className="rg-head__h" tabIndex={-1} data-step-h>{title}</h2>
      <p className="rg-head__p">{sub}</p>
    </div>
  )
}

const fmtDate = (iso: string) => { const t = new Date(iso); return isNaN(+t) ? '' : t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) }

function Pass({ rec }: { rec: Saved }) {
  const b = bars(rec.id)
  let x = 0
  return (
    <div className="rg-printer">
      <div className="rg-printer__slot" aria-hidden="true" />
      <div className="rg-printer__out">
        <article className="rg-pass" aria-label={`Interest pass for ${rec.name}`}>
          <div className="rg-pass__main">
            <div className="rg-pass__top">
              <span className="rg-pass__brand">
                <img className="rg-pass__logo" src="/images/urja-logo-dark.png" width={520} height={210} alt="URJA" loading="lazy" decoding="async" />
                <i>2027</i>
              </span>
              <span className="rg-pass__kind">Interest pass · not a ticket</span>
            </div>
            <p className="rg-pass__name">{rec.name}</p>
            <p className="rg-pass__college">{rec.college}</p>
            <p className="rg-pass__k">Sports</p>
            <ul className="rg-pass__sports">
              {rec.sports.map(id => <li key={id}>{sportName(id)}</li>)}
            </ul>
            {rec.madness.length > 0 && <p className="rg-pass__mmm">+ Mid Match Madness: {rec.madness.map(m => m.split(':')[1]).join(', ')}</p>}
            <p className="rg-pass__small">{FEST.host}, {FEST.city} · Dates to be announced</p>
          </div>
          <div className="rg-pass__stub">
            <p className="rg-pass__k">Interest ID</p>
            <p className="rg-pass__id">{rec.id}</p>
            <p className="rg-pass__k">Entry</p>
            <p className="rg-pass__v">{rec.thapar === 'yes' ? 'Thapar student' : 'Guest college'}</p>
            {rec.savedAt && <><p className="rg-pass__k">Saved</p><p className="rg-pass__v">{fmtDate(rec.savedAt)}</p></>}
            <svg className="rg-pass__bars" viewBox={`0 0 ${b.reduce((a, w) => a + w + 1.4, 0)} 40`} preserveAspectRatio="none" aria-hidden="true">
              {b.map((w, i) => { const r = <rect key={i} x={x} width={w} height="40" />; x += w + 1.4; return r })}
            </svg>
          </div>
          <span className="rg-pass__shine" aria-hidden="true" />
        </article>
      </div>
    </div>
  )
}

/** Draws the pass on a canvas (2x) and downloads it as a PNG. Uses the page's own self-hosted fonts. */
async function drawPass(rec: Saved): Promise<Blob | null> {
  const W = 1200, H = 600, S = 2
  await Promise.all(['800 80px "Barlow Condensed"', '700 30px "Barlow Condensed"', '40px "Archivo Black"', '500 16px "IBM Plex Mono"',
    '24px "DM Sans"', 'italic 30px "Instrument Serif"'].map(f => document.fonts.load(f).catch(() => null)))
  const c = document.createElement('canvas'); c.width = W * S; c.height = H * S
  const g = c.getContext('2d'); if (!g) return null
  g.scale(S, S)
  const INK = '#0E0C0B', PAPER = '#F3ECDE', LIME = '#E0A64B', CLAY = '#E8743B', MUTED = 'rgba(14,12,11,.6)'
  g.fillStyle = INK; g.fillRect(0, 0, W, H)
  const P = 40, R = 28, SX = 860
  g.fillStyle = PAPER; g.beginPath(); g.roundRect(P, P, W - P * 2, H - P * 2, R); g.fill()
  // perforation notches + dashed line
  g.fillStyle = INK; for (const y of [P, H - P]) { g.beginPath(); g.arc(SX, y, 22, 0, Math.PI * 2); g.fill() }
  g.strokeStyle = 'rgba(14,12,11,.35)'; g.lineWidth = 2; g.setLineDash([8, 10]); g.beginPath(); g.moveTo(SX, P + 34); g.lineTo(SX, H - P - 34); g.stroke(); g.setLineDash([])
  // lime band on the stub
  g.fillStyle = LIME; g.beginPath(); g.roundRect(SX + 24, P + 24, W - P - SX - 48, 10, 5); g.fill()
  const L = P + 44
  const logo = new Image()
  logo.src = '/images/urja-logo-dark.png'
  await logo.decode().catch(() => undefined)
  g.textBaseline = 'alphabetic'
  if (logo.complete && logo.naturalWidth > 0) {
    g.drawImage(logo, L, P + 42, 114, 46)
    g.font = 'italic 34px "Instrument Serif"'; g.fillStyle = CLAY; g.fillText('2027', L + 124, P + 78)
  } else {
    g.fillStyle = INK
    g.font = '40px "Archivo Black"'; g.fillText('URJA', L, P + 76)
    const uw = g.measureText('URJA ').width
    g.font = 'italic 34px "Instrument Serif"'; g.fillStyle = CLAY; g.fillText('2027', L + uw, P + 76)
  }
  g.font = '500 15px "IBM Plex Mono"'; g.fillStyle = MUTED; g.textAlign = 'right'
  g.fillText('INTEREST PASS · NOT A TICKET', SX - 40, P + 70); g.textAlign = 'left'
  // name, fitted to the main column
  let fs = 96; const maxW = SX - L - 40, nm = rec.name.toUpperCase()
  do { g.font = `800 ${fs}px "Barlow Condensed"`; fs -= 4 } while (g.measureText(nm).width > maxW && fs > 36)
  g.fillStyle = INK; g.fillText(nm, L, P + 186)
  g.font = '22px "DM Sans"'; g.fillStyle = MUTED
  let col = rec.college; while (g.measureText(col).width > maxW && col.length > 4) col = col.slice(0, -2)
  g.fillText(col === rec.college ? col : col + '…', L, P + 224)
  g.font = '500 14px "IBM Plex Mono"'; g.fillText('SPORTS', L, P + 284)
  // sport pills
  g.font = '700 26px "Barlow Condensed"'; let x = L, y = P + 300
  for (const id of rec.sports) {
    const t = sportName(id).toUpperCase(), w = g.measureText(t).width + 32
    if (x + w > SX - 40) { x = L; y += 50 }
    g.fillStyle = INK; g.beginPath(); g.roundRect(x, y, w, 40, 20); g.fill()
    g.fillStyle = PAPER; g.fillText(t, x + 16, y + 29); x += w + 10
  }
  if (rec.madness.length) {
    g.font = '18px "DM Sans"'; g.fillStyle = MUTED
    let m = '+ Mid Match Madness: ' + rec.madness.map(k => k.split(':')[1]).join(', ')
    while (g.measureText(m).width > maxW && m.length > 10) m = m.slice(0, -2)
    g.fillText(m, L, y + 76)
  }
  g.font = '500 13px "IBM Plex Mono"'; g.fillStyle = MUTED
  g.fillText(`${FEST.host.toUpperCase()}, ${FEST.city.toUpperCase()} · DATES TO BE ANNOUNCED`, L, H - P - 34)
  // stub
  const X = SX + 40
  const kv = (k: string, v: string, yy: number, big = false) => {
    g.font = '500 13px "IBM Plex Mono"'; g.fillStyle = MUTED; g.fillText(k, X, yy)
    g.font = big ? '800 50px "Barlow Condensed"' : '700 28px "Barlow Condensed"'; g.fillStyle = INK; g.fillText(v.toUpperCase(), X, yy + (big ? 50 : 32))
  }
  kv('INTEREST ID', rec.id, P + 100, true)
  kv('ENTRY', rec.thapar === 'yes' ? 'Thapar student' : 'Guest college', P + 200)
  if (rec.savedAt) kv('SAVED', fmtDate(rec.savedAt), P + 268)
  const b = bars(rec.id), bw = W - P - 40 - X, total = b.reduce((a, w) => a + w + 1.4, 0), k = bw / total
  let bx = X; g.fillStyle = INK
  for (const w of b) { g.fillRect(bx, H - P - 120, w * k, 76); bx += (w + 1.4) * k }
  return new Promise(res => c.toBlob(res, 'image/png'))
}

function DownloadBtn({ rec }: { rec: Saved }) {
  const [st, setSt] = useState<'idle' | 'busy' | 'done'>('idle')
  const run = async () => {
    setSt('busy')
    const blob = await drawPass(rec)
    if (!blob) { setSt('idle'); return }
    const url = URL.createObjectURL(blob), a = document.createElement('a')
    a.href = url; a.download = `urja-2027-interest-${rec.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
    setSt('done'); setTimeout(() => setSt('idle'), 2400)
  }
  return (
    <button type="button" className={'rg-btn rg-btn--accent rg-dl-btn is-' + st} onClick={run} disabled={st === 'busy'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path className="rg-dl-btn__arrow" d="M12 4v11M7 10l5 5 5-5" /><path d="M5 19h14" /></svg>
      {st === 'busy' ? 'Preparing…' : st === 'done' ? 'Downloaded' : 'Download as PNG'}
      <span className="rg-sr" aria-live="polite">{st === 'done' ? 'Pass downloaded as PNG' : ''}</span>
    </button>
  )
}
