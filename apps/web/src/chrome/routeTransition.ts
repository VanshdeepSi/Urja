// GPU-light 8-slat 3D Slat Shutter route transition:
// - Fast GPU-composited rotateY flip without expensive full-screen gradient rasterization or preserve-3d sorting.
// - Instant prefetch of target HTML while closing + zero-flash arrival handoff via .has-slat-veil.
// - Navigating to Home ('/') displays the full animated URJA main logo (letters + sweeping arrow).

const SHUTTER_KEY = 'urja27.slatWipe'

// Back / forward restores a page from the bfcache exactly as it was left: with the shutter closed over it. Open it.
window.addEventListener('pageshow', e => {
  if (!e.persisted) return
  document.documentElement.classList.remove('has-slat-veil')
  document.querySelectorAll('.slat-shutter').forEach(n => n.remove())
})
const CLOSE_MS = 165
const FLASH_MS = 110
const OPEN_MS = 190
const SLAT_COUNT = 8

const ROUTE_META: Record<string, { title: string; accent: string; home?: boolean }> = {
  '/': { title: 'URJA 2027', accent: '#E58A55', home: true },
  '/events': { title: 'EVENTS', accent: '#5B9BF2' },
  '/schedule': { title: 'EVENTS', accent: '#5B9BF2' },
  '/map': { title: 'CAMPUS MAP', accent: '#D9733B' },
  '/gallery': { title: 'GALLERY', accent: '#D9536A' },
  '/team': { title: 'TEAM', accent: '#7C7FE6' },
  '/faq': { title: 'FAQS', accent: '#E3AC4F' },
  '/contact': { title: 'CONTACT', accent: '#D9733B' },
  '/register': { title: 'REGISTER', accent: '#E3AC4F' },
  '/privacy': { title: 'PRIVACY', accent: '#F3EADB' },
  '/live': { title: 'MATCH DESK', accent: '#5B9BF2', home: true },
  '/campus': { title: 'TIET GROUNDS', accent: '#D9733B', home: true },
  '/predictions': { title: 'PREDICTIONS', accent: '#E3AC4F', home: true },
  '/goodies': { title: 'FEST PASS', accent: '#7C7FE6', home: true },
}

function metaForHref(href: string) {
  const path = href.split('?')[0].split('#')[0].replace(/\/$/, '') || '/'
  return ROUTE_META[path] ?? { title: 'URJA 2027', accent: '#E58A55' }
}

function createShutterEl(meta: { title: string; accent: string; home?: boolean }, initialState: 'open-start' | 'closed'): HTMLDivElement {
  const root = document.createElement('div')
  root.className = `slat-shutter ${initialState === 'closed' ? 'is-closed is-flash' : ''}`
  root.style.setProperty('--shutter-accent', meta.accent)
  root.setAttribute('aria-hidden', 'true')

  const slats = document.createElement('div')
  slats.className = 'slat-shutter__slats'
  for (let i = 0; i < SLAT_COUNT; i++) {
    const s = document.createElement('span')
    s.className = 'slat-shutter__slat'
    s.style.setProperty('--i', String(i))
    slats.appendChild(s)
  }

  const flash = document.createElement('div')
  flash.className = 'slat-shutter__flash'

  if (meta.home) {
    const lockup = document.createElement('div')
    lockup.className = 'slat-shutter__logo'

    const letters = document.createElement('img')
    letters.className = 'slat-shutter__letters'
    letters.src = '/images/urja-logo-letters.png'
    letters.width = 520
    letters.height = 210
    letters.decoding = 'sync'
    letters.alt = ''

    const arrow = document.createElement('img')
    arrow.className = 'slat-shutter__arrow slat-shutter__arrow--over'
    arrow.src = '/images/urja-logo-arrow.png'
    arrow.width = 520
    arrow.height = 210
    arrow.decoding = 'sync'
    arrow.alt = ''

    const sub = document.createElement('span')
    sub.className = 'slat-shutter__sub'
    sub.textContent = '2027 · THAPAR INSTITUTE'

    lockup.append(letters, arrow)
    flash.append(lockup, sub)
  } else {
    const label = document.createElement('span')
    label.className = 'slat-shutter__title'
    label.textContent = meta.title

    const arrow = document.createElement('img')
    arrow.className = 'slat-shutter__arrow'
    arrow.src = '/images/urja-logo-arrow.png'
    arrow.width = 520
    arrow.height = 210
    arrow.decoding = 'sync'
    arrow.alt = ''

    flash.append(label, arrow)
  }

  root.append(slats, flash)
  return root
}

/** Play the snappy GPU-composited 3D Slat Shutter close + flash and prefetch destination page. */
export function navigateWithTransition(href: string) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduced || !document.body) {
    window.location.assign(href)
    return
  }

  const meta = metaForHref(href)
  try {
    sessionStorage.setItem(SHUTTER_KEY, JSON.stringify(meta))
    if (href === '/' || href.startsWith('/#')) sessionStorage.setItem('urja27.fromPage', '1')
  } catch { /* private mode */ }

  // Prefetch HTML document immediately so navigation resolves from cache while slats close
  const prefetch = document.createElement('link')
  prefetch.rel = 'prefetch'
  prefetch.href = href
  document.head?.appendChild(prefetch)

  document.querySelector('.slat-shutter')?.remove()
  const el = createShutterEl(meta, 'open-start')
  document.body.appendChild(el)
  requestAnimationFrame(() => {
    el.classList.add('is-closed')
  })

  window.setTimeout(() => {
    el.classList.add('is-flash')
  }, CLOSE_MS - 35)

  window.setTimeout(() => {
    window.location.assign(href)
  }, CLOSE_MS + FLASH_MS)
}

/** Smoothly hand off from sync boot veil (.has-slat-veil) and flip the 3D slats open. */
export function playArrivalWipe() {
  let raw: string | null = null
  try {
    raw = sessionStorage.getItem(SHUTTER_KEY)
    if (raw) sessionStorage.removeItem(SHUTTER_KEY)
  } catch { /* private mode */ }
  document.documentElement.classList.remove('has-slat-veil')
  if (!raw || !document.body) return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

  let meta: { title: string; accent: string; home?: boolean } = { title: 'URJA 2027', accent: '#E58A55', home: true }
  try {
    const parsed = JSON.parse(raw) as Partial<typeof meta>
    if (parsed.title && parsed.accent) meta = { title: parsed.title, accent: parsed.accent, home: parsed.home }
  } catch { /* fallback default */ }

  const el = createShutterEl(meta, 'closed')
  document.body.appendChild(el)
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      el.classList.remove('is-flash', 'is-closed')
      el.classList.add('is-opening')
      window.setTimeout(() => el.remove(), OPEN_MS + 40)
    })
  })
}

/** Shared click handler helper for internal page navigation anchors. */
export function handleRouteClick(href: string, onBefore?: () => void) {
  return (e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean; preventDefault: () => void }) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    if (!href.startsWith('/')) return
    e.preventDefault()
    onBefore?.()
    navigateWithTransition(href)
  }
}
