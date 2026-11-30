// Team (/team): the URJA '26 organising team (the URJA 2027 team is to be announced). Groups as sections with a
// sticky index and search on desktop, monogram cards (deterministic colour per name) with a pointer-follow tilt
// and light, a staggered reveal, and a closing volunteer band. Reduced motion: no tilt, no stagger.
import { useEffect, useMemo, useRef, useState } from 'react'
import { PageHero } from '../PageHero'
import { TEAM_26, photo, type Member } from '../data'
import './team.css'

const TONES = ['clay', 'lime', 'paper', 'indigo', 'night'] as const
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const pad2 = (n: number) => String(n).padStart(2, '0')
function hash(s: string) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return h >>> 0 }
const initials = (name: string) => {
  const w = name.trim().split(/\s+/)
  return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : name.slice(0, 2)).toUpperCase()
}
const TOTAL = TEAM_26.reduce((a, g) => a + g.members.length, 0)

function Hl({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return <>{text}</>
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>
}

export default function Team() {
  const [q, setQ] = useState('')
  const query = q.trim()
  const groups = useMemo(() => TEAM_26.map((g, gi) => ({
    ...g, id: 'g-' + slug(g.group), no: gi + 1,
    shown: g.members.filter(m => !query || (m.name + ' ' + m.role).toLowerCase().includes(query.toLowerCase())),
  })), [query])
  const found = groups.reduce((a, g) => a + g.shown.length, 0)

  // scrollspy for the index
  const [active, setActive] = useState(groups[0].id)
  useEffect(() => {
    const secs = [...document.querySelectorAll<HTMLElement>('.tm-group')]
    const io = new IntersectionObserver(es => {
      es.forEach(e => { if (e.isIntersecting) setActive(e.target.id) })
    }, { rootMargin: '-35% 0px -60% 0px' })
    secs.forEach(s => io.observe(s))
    return () => io.disconnect()
  }, [query])

  // staggered reveal of cards per batch entering the viewport
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>('.tm-card:not(.is-in)')]
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.forEach(e => e.classList.add('is-in')); return
    }
    const io = new IntersectionObserver(es => {
      es.filter(e => e.isIntersecting).forEach((e, i) => {
        const el = e.target as HTMLElement
        el.style.setProperty('--d', `${Math.min(i, 10) * 55}ms`); el.classList.add('is-in'); io.unobserve(el)
      })
    }, { rootMargin: '0px 0px -6% 0px', threshold: .05 })
    els.forEach(e => io.observe(e))
    return () => io.disconnect()
  }, [query])

  // '/' focuses search
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !/input|textarea|select/i.test(t.tagName)) { e.preventDefault(); input.current?.focus() }
    }
    addEventListener('keydown', on); return () => removeEventListener('keydown', on)
  }, [])

  // keep the results in view while typing (the list above may collapse)
  const toTop = () => {
    const sec = document.querySelector<HTMLElement>('.tm')
    if (!sec) return
    const top = sec.getBoundingClientRect().top + scrollY - (innerWidth > 960 ? 40 : 60)
    if (scrollY > top) window.scrollTo({ top, behavior: 'instant' })
  }

  const jump = (e: React.MouseEvent, id: string) => {
    const el = document.getElementById(id); if (!el) return
    e.preventDefault()
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    history.replaceState(null, '', '#' + id)
    el.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }

  return (
    <>
      <PageHero eyebrow="Team · URJA ’26" title={['The crew', 'behind URJA']} photos={[1, 12]}
        lede={<>The URJA 2027 organising team will be announced soon. Until then, meet the <em className="tm-serif">{TOTAL} students</em> who ran URJA ’26.</>}>
      </PageHero>

      <section className="sect tm" aria-labelledby="tm-h">
        <div className="wrap tm__grid">
          <aside className="tm-side">
            <h2 id="tm-h" className="tm-side__h">{TOTAL} people.<br /><em className="tm-serif">{TEAM_26.length} teams.</em> One fest.</h2>

            <div className="tm-search">
              <label htmlFor="tm-q" className="sr-only">Search the team by name or role</label>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
              <input id="tm-q" ref={input} type="search" value={q} placeholder="Search name or role" autoComplete="off" spellCheck={false}
                onChange={e => { setQ(e.target.value); toTop() }} onKeyDown={e => { if (e.key === 'Escape' && q) { e.preventDefault(); setQ('') } }} />
              {q ? <button type="button" className="tm-search__x" onClick={() => { setQ(''); input.current?.focus() }} aria-label="Clear search">×</button>
                : <kbd className="tm-search__k" aria-hidden="true">/</kbd>}
            </div>
            <p className="tm-found mono" aria-live="polite">{query ? `${found} of ${TOTAL} match “${query}”` : `${TOTAL} members`}</p>

            <nav className="tm-index" aria-label="Team groups">
              <ol>
                {groups.map(g => (
                  <li key={g.id}>
                    <a href={'#' + g.id} onClick={e => jump(e, g.id)} aria-current={active === g.id ? 'true' : undefined}
                      className={g.shown.length ? '' : 'is-empty'}>
                      <span className="tm-index__no mono">{pad2(g.no)}</span>
                      <span className="tm-index__t">{g.group}</span>
                      <span className="tm-index__n mono">{g.shown.length}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>

          <div className="tm-main">
            {groups.map(g => g.shown.length > 0 && (
              <section key={g.id} id={g.id} className="tm-group" aria-labelledby={g.id + '-h'}>
                <header className="tm-group__head">
                  <span className="tm-group__no mono">{pad2(g.no)}</span>
                  <h2 id={g.id + '-h'} className="tm-group__h" tabIndex={-1}>{g.group}</h2>
                  <span className="tm-group__n mono">{pad2(g.shown.length)} {g.shown.length === 1 ? 'member' : 'members'}</span>
                </header>
                <ul className="tm-cards">
                  {g.shown.map(m => <Card key={m.name + m.role} m={m} q={query} />)}
                </ul>
              </section>
            ))}
            {found === 0 && (
              <div className="tm-empty" role="status">
                <p className="tm-empty__h">No one by that name.</p>
                <p>Nobody on the URJA ’26 team matches “{query}”. Try a first name or a role like “events”.</p>
                <button type="button" className="tm-btn tm-btn--ghost" onClick={() => setQ('')}>Clear search</button>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="tm-band" aria-labelledby="tm-band-h">
        <img className="tm-band__bg" src={photo(14)} width={1067} height={1600} alt="" loading="lazy" decoding="async" />
        <div className="wrap tm-band__in">
          <h2 id="tm-band-h" className="tm-band__h">Want to volunteer<br />for <em className="tm-serif">URJA 2027?</em></h2>
          <p className="tm-band__p">Games, events, logistics, hospitality, design, media and tech: every team needs hands. Tell us where you would fit.</p>
          <a className="tm-btn" href="/contact">Get in touch <span aria-hidden="true">→</span></a>
        </div>
      </section>
    </>
  )
}

function Card({ m, q }: { m: Member; q: string }) {
  const h = hash(m.name)
  const tone = TONES[h % TONES.length]
  const angle = (h >>> 8) % 4
  const ref = useRef<HTMLLIElement>(null)
  const raf = useRef(0)
  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const el = ref.current!, r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      el.style.setProperty('--mx', `${x * 100}%`); el.style.setProperty('--my', `${y * 100}%`)
      el.style.setProperty('--rx', `${(.5 - y) * 10}deg`); el.style.setProperty('--ry', `${(x - .5) * 12}deg`)
      el.classList.add('is-hot')
    })
  }
  const onLeave = () => {
    cancelAnimationFrame(raf.current)
    const el = ref.current!
    el.classList.remove('is-hot'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg')
  }
  return (
    <li ref={ref} className={`tm-card tm-card--${tone}`} onPointerMove={onMove} onPointerLeave={onLeave}>
      <div className="tm-card__in">
        <div className={`tm-tile tm-tile--a${angle}`} aria-hidden="true">
          <span className="tm-tile__m">{initials(m.name)}</span>
          <svg className="tm-tile__mark" viewBox="0 0 32 32"><path d="M6 24h5l5-12h-5z" /><path d="M13 27h5l7-21h-5z" /><path d="M20 23h5l5-13h-5z" /></svg>
        </div>
        <div className="tm-card__txt">
          <h3 className="tm-card__name"><Hl text={m.name} q={q} /></h3>
          <p className="tm-card__role"><Hl text={m.role} q={q} /></p>
        </div>
        <span className="tm-card__light" aria-hidden="true" />
      </div>
    </li>
  )
}
