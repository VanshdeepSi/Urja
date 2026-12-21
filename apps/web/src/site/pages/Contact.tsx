// Contact: big email / phone cards (each with copy-to-clipboard and an animated "Copied" tick), a venue card with
// a stylised SVG campus graphic and an "Open in Google Maps" link (a plain link, no embed, no request), and a
// message form with inline validation. There is no backend: submitting opens the visitor's email app with a
// prefilled message to the fest address, and the copy says so.
import { copyText } from '../clipboard'
import { useEffect, useId, useRef, useState } from 'react'
import Faq from './Faq'
import { PageHero } from '../PageHero'
import { FEST } from '../data'
import { useReveal } from '../useReveal'
import './contact.css'

const MAPS = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${FEST.host}, ${FEST.city}`)

const TOPICS = [
  { id: 'general', label: 'General enquiry' },
  { id: 'participation', label: 'Participation' },
  { id: 'volunteer', label: 'Volunteer for URJA 2027' },
  { id: 'sponsorship', label: 'Sponsorship & partnerships' },
  { id: 'media', label: 'Media & press' },
  { id: 'other', label: 'Something else' },
] as const

export function CopyBtn({ value, what }: { value: string; what: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const run = async () => {
    const ok = await copyText(value)
    setState(ok ? 'ok' : 'fail')
    clearTimeout(timer.current); timer.current = window.setTimeout(() => setState('idle'), 2200)
  }
  return (
    <button type="button" className={'ct-copy is-' + state} onClick={run} aria-label={`Copy ${what}`}>
      <span className="ct-copy__face ct-copy__face--idle" aria-hidden="true">
        <svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>
        Copy
      </span>
      <span className="ct-copy__face ct-copy__face--done" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path className="ct-copy__tick" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        {state === 'fail' ? 'Press Ctrl+C' : 'Copied'}
      </span>
      <span className="ct-sr" aria-live="polite">{state === 'ok' ? `${what} copied to clipboard` : state === 'fail' ? 'Could not copy' : ''}</span>
    </button>
  )
}

function Campus() {
  // A stylised, not-to-scale campus: blocks, a running track, a ground, courts, roads and a pin. Decorative only.
  return (
    <svg className="ct-map" viewBox="0 0 560 360" aria-hidden="true">
      <defs>
        <pattern id="ct-dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.2" /></pattern>
        <radialGradient id="ct-glow"><stop offset="0" stopColor="rgb(224 166 75)" stopOpacity=".38" /><stop offset="1" stopColor="rgb(224 166 75)" stopOpacity="0" /></radialGradient>
      </defs>
      <rect className="ct-map__dots" width="560" height="360" fill="url(#ct-dots)" />
      <g className="ct-map__roads">
        <path d="M-10 250 C 120 240 200 300 330 286 S 520 230 580 236" />
        <path d="M150 -10 C 160 90 140 180 170 370" />
        <path d="M420 -10 C 410 80 440 170 430 370" />
      </g>
      <g className="ct-map__blocks">
        <rect x="30" y="40" width="80" height="46" rx="4" /><rect x="30" y="98" width="52" height="60" rx="4" /><rect x="92" y="98" width="34" height="60" rx="4" />
        <rect x="190" y="34" width="70" height="40" rx="4" /><rect x="270" y="34" width="44" height="40" rx="4" />
        <rect x="460" y="40" width="74" height="54" rx="4" /><rect x="460" y="106" width="74" height="40" rx="4" />
        <rect x="40" y="290" width="70" height="44" rx="4" /><rect x="470" y="276" width="62" height="56" rx="4" />
      </g>
      <g className="ct-map__track">
        <rect x="196" y="104" width="196" height="116" rx="58" />
        <rect x="210" y="118" width="168" height="88" rx="44" />
        <rect className="ct-map__field" x="232" y="134" width="124" height="56" rx="28" />
      </g>
      <g className="ct-map__courts">
        <rect x="236" y="300" width="40" height="26" /><path d="M256 300v26" />
        <rect x="290" y="300" width="40" height="26" /><path d="M310 300v26" />
        <rect x="344" y="300" width="40" height="26" /><path d="M364 300v26" />
      </g>
      <g className="ct-map__pin" transform="translate(294 162)">
        <circle className="ct-map__glow" r="90" fill="url(#ct-glow)" />
        <circle className="ct-map__ring" r="18" /><circle className="ct-map__ring ct-map__ring--2" r="18" />
        <g className="ct-map__drop">
          <path d="M0 0 C -6 -14 -20 -22 -20 -38 a 20 20 0 0 1 40 0 C 20 -22 6 -14 0 0Z" />
          <circle cy="-38" r="7" />
        </g>
      </g>
    </svg>
  )
}

type F = { name: string; email: string; topic: string; message: string }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const validate = (f: F): Partial<Record<keyof F, string>> => ({
  ...(f.name.trim().length < 2 ? { name: 'Tell us your name.' } : {}),
  ...(!EMAIL_RE.test(f.email.trim()) ? { email: f.email.trim() ? 'That email address doesn’t look right.' : 'Add an email so the team can reply.' } : {}),
  ...(!f.topic ? { topic: 'Pick a topic.' } : {}),
  ...(f.message.trim().length < 10 ? { message: f.message.trim() ? 'A little more detail, please (10 characters or more).' : 'Write your message.' } : {}),
})

function MessageForm() {
  const uid = useId()
  const initialTopic = new URLSearchParams(location.search).get('topic') ?? ''
  const [f, setF] = useState<F>({ name: '', email: '', topic: TOPICS.some(t => t.id === initialTopic) ? initialTopic : '', message: '' })
  const [touched, setTouched] = useState<Partial<Record<keyof F, boolean>>>({})
  const [sent, setSent] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const errs = validate(f)
  const show = (k: keyof F) => touched[k] && errs[k]
  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF(v => ({ ...v, [k]: e.target.value }))
  const blur = (k: keyof F) => () => setTouched(t => ({ ...t, [k]: true }))
  const topic = TOPICS.find(t => t.id === f.topic)

  const mailto = () => {
    const subject = `[URJA 2027] ${topic?.label ?? 'Message'} · ${f.name.trim()}`
    const body = `${f.message.trim()}\n\n${f.name.trim()}\n${f.email.trim()}\n\n(Sent from the contact page of the URJA 2027 website)`
    return `mailto:${FEST.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({ name: true, email: true, topic: true, message: true })
    const bad = (Object.keys(errs) as (keyof F)[])[0]
    if (bad) { form.current?.querySelector<HTMLElement>(`[name="${bad}"]`)?.focus(); return }
    if (FEST.contactLive) window.location.href = mailto()
    setSent(true)
  }

  const field = (k: keyof F) => ({
    name: k, value: f[k], onChange: set(k), onBlur: blur(k),
    'aria-invalid': show(k) ? true : undefined,
    'aria-describedby': [show(k) ? `${uid}-${k}-err` : '', k === 'message' ? `${uid}-message-hint` : ''].filter(Boolean).join(' ') || undefined,
  })
  const err = (k: keyof F) => <p id={`${uid}-${k}-err`} className={'ct-err' + (show(k) ? ' is-on' : '')} aria-live="polite">{show(k) ? errs[k] : ''}</p>

  if (sent) return (
    <div className="ct-sent" role="status">
      <svg className="ct-sent__icon" viewBox="0 0 64 64" aria-hidden="true">
        <rect x="8" y="16" width="48" height="34" rx="4" /><path d="M10 19l22 17 22-17" />
      </svg>
      <h3 className="ct-sent__h">Message ready</h3>
      <p>The URJA 2027 contact address isn’t published yet, so nothing was sent. Your message is ready to send as soon as it is.</p>
      <div className="ct-sent__row">
        <button type="button" className="ct-btn ct-btn--ghost" onClick={() => setSent(false)}>Edit message</button>
      </div>
    </div>
  )

  return (
    <form ref={form} className="ct-form" noValidate onSubmit={submit} aria-describedby={`${uid}-how`}>
      <div className="ct-row">
        <div className={'ct-field' + (show('name') ? ' is-bad' : '')}>
          <label htmlFor={`${uid}-name`}>Your name</label>
          <input id={`${uid}-name`} aria-label="Your name" {...field('name')} type="text" autoComplete="name" />
          {err('name')}
        </div>
        <div className={'ct-field' + (show('email') ? ' is-bad' : '')}>
          <label htmlFor={`${uid}-email`}>Email</label>
          <input id={`${uid}-email`} aria-label="Email" {...field('email')} type="email" autoComplete="email" inputMode="email" />
          {err('email')}
        </div>
      </div>
      <div className={'ct-field ct-field--select' + (show('topic') ? ' is-bad' : '')}>
        <label htmlFor={`${uid}-topic`}>Topic</label>
        <select id={`${uid}-topic`} {...field('topic')}>
          <option value="" disabled>Choose a topic</option>
          {TOPICS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        {err('topic')}
        {f.topic === 'volunteer' && <p className="ct-note">Volunteering: tell us your college, year and what you’d like to help with, so the team knows where you’d fit.</p>}
      </div>
      <div className={'ct-field' + (show('message') ? ' is-bad' : '')}>
        <label htmlFor={`${uid}-message`}>Message</label>
        <textarea id={`${uid}-message`} {...field('message')} rows={6} maxLength={2000} />
        <p id={`${uid}-message-hint`} className="ct-hint">{f.message.length} / 2000</p>
        {err('message')}
      </div>
      <div className="ct-submit">
        <p id={`${uid}-how`} className="ct-how">
          <span className="ct-how__dot" aria-hidden="true" />
          <span>This site has no form server, and the URJA 2027 contact address is not published yet, so nothing is sent.</span>
        </p>
        <button type="submit" className="ct-btn ct-btn--accent ct-btn--big">
          Prepare message <span aria-hidden="true">→</span>
        </button>
      </div>
    </form>
  )
}

export default function Contact() {
  useReveal()
  useEffect(() => {
    // Direct links can arrive before the lazy page has mounted.
    if (['#faq', '#contact', '#message'].includes(location.hash)) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    }
  }, [])
  return (
    <>
      <PageHero title={['Contact', '& FAQs']} photos={[1, 14]}
        lede="Find answers about participation, travel and accommodation, or get in touch with the URJA team.">
        <nav className="ct-links" aria-label="Contact and FAQs">
          <a className="ct-btn ct-btn--accent" href="#faq">Browse FAQs ↓</a>
          <a className="ct-btn ct-btn--ghost" href="#contact">Contact details ↓</a>
        </nav>
      </PageHero>

      <section id="contact" className="sect ct" aria-labelledby="ct-h">
        <div className="wrap">
          <div className="sect__head">
            <div>
              <h2 id="ct-h" className="sect__h reveal">Reach<br />the team</h2>
            </div>
            <p className="sect__p reveal">The URJA 2027 email and phone are published with the announcement.</p>
          </div>

          <div className="ct-cards">
            <article className="ct-card reveal">
              <div className="ct-card__top">
                <span className="ct-card__k">Email</span>
                <svg className="ct-card__ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
              </div>
              <p className="ct-card__v ct-card__v--mail">
                <span className="ct-card__line">{FEST.email.split('@')[0]}</span><span className="ct-card__line ct-card__line--dim">@{FEST.email.split('@')[1]}</span>
              </p>
              <div className="ct-card__foot">
                <p>Participation, volunteering, sponsorship, media</p>
              </div>
            </article>
            <article className="ct-card reveal" style={{ '--d': '80ms' } as React.CSSProperties}>
              <div className="ct-card__top">
                <span className="ct-card__k">Phone</span>
                <svg className="ct-card__ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h3l1.6 4.2-2 1.4a11 11 0 0 0 5.7 5.7l1.4-2 4.2 1.6v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" /></svg>
              </div>
              <p className="ct-card__v">
                <span className="ct-card__line">{FEST.phone.slice(0, 3)} {FEST.phone.slice(4, 9)}</span><span className="ct-card__line">{FEST.phone.slice(10)}</span>
              </p>
              <div className="ct-card__foot">
                <p>Published with the URJA 2027 announcement</p>
              </div>
            </article>
          </div>

          <div className="ct-lower">
            <article className="ct-venue reveal" aria-labelledby="ct-venue-h">
              <div className="ct-venue__art"><Campus /><span className="ct-venue__scale">Stylised illustration · not to scale</span></div>
              <div className="ct-venue__body">
                <p className="ct-card__k">Venue</p>
                <h3 id="ct-venue-h" className="ct-venue__h">Thapar Institute of Engineering &amp; Technology</h3>
                <p className="ct-venue__addr">{FEST.city}, India</p>
                <p className="ct-venue__p">Matches run across the campus grounds, courts, track and indoor halls. Patiala is connected by road and rail; participants arrange their own travel.</p>
                <a className="ct-btn ct-btn--ghost" href={MAPS} target="_blank" rel="noopener noreferrer">
                  Open in Google Maps <span aria-hidden="true">↗</span><span className="ct-sr"> (opens in a new tab)</span>
                </a>
              </div>
            </article>

            <div id="message" className="ct-msg reveal" style={{ '--d': '80ms' } as React.CSSProperties}>
              <h2 className="ct-msg__h">Write to <em>URJA</em></h2>
              <MessageForm />
            </div>
          </div>
        </div>
      </section>
      <Faq />
    </>
  )
}
