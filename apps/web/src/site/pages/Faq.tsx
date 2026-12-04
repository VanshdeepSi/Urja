// FAQs: live search (matches highlighted, answers that match open themselves), an accordion whose panels animate
// their height with grid-template-rows 0fr -> 1fr and whose +/x icon morphs, arrow-key navigation between questions
// (WAI-ARIA accordion pattern), and a "still have questions" card that links to /contact.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { PageHero } from '../PageHero'
import { FAQS } from '../data'
import { useReveal } from '../useReveal'
import './faq.css'

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'")

/** Splits text around case-insensitive matches of q and wraps the matches in <mark>. */
function Hl({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>
  const parts = text.split(new RegExp(`(${esc(q).replace(/'/g, "['’]")})`, 'gi'))
  return <>{parts.map((p, i) => i % 2 ? <mark key={i} className="fq-hl">{p}</mark> : p)}</>
}

export default function Faq() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Set<number>>(() => new Set([0]))
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const uid = useId()
  useReveal()

  const query = q.trim()
  const shown = useMemo(() => {
    const n = norm(query)
    return FAQS.map((f, i) => ({ ...f, i })).filter(f => !n || norm(f.q).includes(n) || norm(f.a).includes(n))
  }, [query])

  // "/" focuses the search from anywhere on the page (unless the user is typing in a field).
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); input.current?.focus() }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  const search = (v: string) => {
    setQ(v)
    const n = norm(v.trim())
    // Answers that contain the search text open, so the highlighted match is visible straight away.
    setOpen(n ? new Set(FAQS.flatMap((f, i) => norm(f.a).includes(n) ? [i] : [])) : new Set())
  }
  const toggle = (i: number) => setOpen(s => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n })
  const allOpen = shown.length > 0 && shown.every(f => open.has(f.i))
  const setAll = () => setOpen(allOpen ? new Set() : new Set(shown.map(f => f.i)))

  const onHeadKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const btns = [...(list.current?.querySelectorAll<HTMLButtonElement>('.fq-item__btn') ?? [])]
    const k = btns.indexOf(e.currentTarget)
    const to = e.key === 'ArrowDown' ? (k + 1) % btns.length : e.key === 'ArrowUp' ? (k - 1 + btns.length) % btns.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : -1
    if (to < 0) return
    e.preventDefault(); btns[to].focus()
  }

  return (
    <>
      <PageHero eyebrow="URJA 2027 · FAQs" title={['Questions,', 'answered']} photos={[17, 12]}
        lede={<>Everything we can tell you about URJA 2027 so far. Dates, fees and participation details are <em className="fq-em">to be announced</em>; anything not here, ask us.</>} />

      <section className="sect fq" aria-labelledby={`${uid}-h`}>
        <div className="wrap fq__grid">
          <aside className="fq__side">
            <div className="fq__sticky">
              <h2 id={`${uid}-h`} className="sect__h reveal">Ask<br />away</h2>

              <div className="fq-search reveal" role="search">
                <label htmlFor={`${uid}-q`} className="fq-search__label">Search the FAQs</label>
                <div className="fq-search__field">
                  <svg className="fq-search__icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>
                  <input ref={input} id={`${uid}-q`} aria-label="Search the FAQs" type="search" value={q} placeholder="Try “fees”, “stay”, “cricket”" autoComplete="off"
                    spellCheck={false} aria-describedby={`${uid}-count`} aria-controls={`${uid}-list`}
                    onChange={e => search(e.target.value)} onKeyDown={e => { if (e.key === 'Escape' && q) { e.preventDefault(); search('') } }} />
                  {q ? <button type="button" className="fq-search__clear" onClick={() => { search(''); input.current?.focus() }} aria-label="Clear search">×</button>
                    : <kbd className="fq-search__kbd" aria-hidden="true">/</kbd>}
                </div>
                <div className="fq-search__meta">
                  <p id={`${uid}-count`} className="fq-search__count" aria-live="polite">
                    {query ? <><b>{shown.length}</b> of {FAQS.length} match “{query}”</> : <>Showing all <b>{FAQS.length}</b></>}
                  </p>
                  {shown.length > 0 && <button type="button" className="fq-search__all" onClick={setAll}>{allOpen ? 'Collapse all' : 'Expand all'}</button>}
                </div>
              </div>

              <StillCard className="fq-still--side" />
            </div>
          </aside>

          <div ref={list} id={`${uid}-list`} className="fq-list">
            {shown.map((f, k) => {
              const on = open.has(f.i)
              const hid = `${uid}-h${f.i}`, pid = `${uid}-p${f.i}`
              return (
                <div key={f.i} className={'fq-item' + (on ? ' is-open' : '')} style={{ '--d': `${Math.min(k, 6) * 40}ms` } as React.CSSProperties}>
                  <h3 className="fq-item__h">
                    <button id={hid} type="button" className="fq-item__btn" aria-expanded={on} aria-controls={pid} onClick={() => toggle(f.i)} onKeyDown={onHeadKey}>
                      <span className="fq-item__n" aria-hidden="true">{String(f.i + 1).padStart(2, '0')}</span>
                      <span className="fq-item__q"><Hl text={f.q} q={query} /></span>
                      <span className="fq-item__icon" aria-hidden="true"><i /><i /></span>
                    </button>
                  </h3>
                  <div id={pid} role="region" aria-labelledby={hid} className="fq-item__panel" inert={!on}>
                    <div className="fq-item__clip">
                      <p className="fq-item__a"><Hl text={f.a} q={query} /></p>
                    </div>
                  </div>
                </div>
              )
            })}
            {shown.length === 0 && (
              <div className="fq-empty">
                <p className="fq-empty__big">No match for “{query}”</p>
                <p>Try a shorter word, or <a href="/contact">ask the URJA team directly</a>.</p>
                <button type="button" className="fq-btn fq-btn--ghost" onClick={() => { search(''); input.current?.focus() }}>Clear search</button>
              </div>
            )}
            <StillCard className="fq-still--end" />
          </div>
        </div>
      </section>
    </>
  )
}

function StillCard({ className }: { className: string }) {
  return (
    <a className={'fq-still reveal ' + className} href="/contact">
      <span className="fq-still__k">Still have questions?</span>
      <span className="fq-still__h">Talk to the <em>URJA team</em></span>
      <span className="fq-still__p">Send a message from the contact page.</span>
      <span className="fq-still__go" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </span>
    </a>
  )
}
