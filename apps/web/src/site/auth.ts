// Accounts on the website: "Sign in with Google" (Google Identity Services) → our API verifies the ID token and returns
// a session, kept in localStorage. On the first sign-in, anything already saved on this device (the register-your-interest
// sports) is uploaded to the account, so nobody loses progress.
export const API = import.meta.env.DEV ? 'http://127.0.0.1:8787' : 'https://api.urja.athrv.dev'
export const GOOGLE_CLIENT_ID = '556131763938-4hjd601fpt5kfe92ctt2varslql06oso.apps.googleusercontent.com'

export interface SessionUser { id: string; email: string; name: string; avatarUrl: string | null; college: string | null; isThapar: boolean; role: string }
export interface Session { token: string; user: SessionUser }
const KEY = 'urja.session'
const listeners = new Set<(s: Session | null) => void>()

export function getSession(): Session | null {
  try { const v = localStorage.getItem(KEY); return v ? JSON.parse(v) as Session : null } catch { return null }
}
function setSession(s: Session | null) {
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY) } catch { /* storage blocked */ }
  listeners.forEach(f => f(s))
}
export function onSession(f: (s: Session | null) => void) { listeners.add(f); return () => { listeners.delete(f) } }
export function signOut() { setSession(null); window.google?.accounts.id.disableAutoSelect() }

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const s = getSession()
  const res = await fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...(s ? { authorization: `Bearer ${s.token}` } : {}), ...init.headers } })
  const data = res.status === 204 ? null : await res.json().catch(() => null)
  if (res.status === 401 && s) setSession(null) // the session expired: show signed-out
  if (!res.ok) throw Object.assign(new Error(data?.error ?? 'request_failed'), { status: res.status })
  return data as T
}

// ---- Google Identity Services ----
declare global {
  interface Window {
    google?: { accounts: { id: {
      initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: 'popup' | 'redirect'; auto_select?: boolean; use_fedcm_for_prompt?: boolean }): void
      renderButton(el: HTMLElement, o: Record<string, unknown>): void
      disableAutoSelect(): void
    } } }
  }
}
let gis: Promise<void> | null = null
function loadGis() {
  gis ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true
    s.onload = () => {
      window.google!.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onCredential, ux_mode: 'popup', auto_select: false, use_fedcm_for_prompt: true })
      resolve()
    }
    s.onerror = () => { gis = null; reject(new Error('google_unavailable')) }
    document.head.appendChild(s)
  })
  return gis
}
async function onCredential({ credential }: { credential: string }) {
  try {
    const s = await api<Session>('/v1/auth/google', { method: 'POST', body: JSON.stringify({ idToken: credential }) })
    setSession(s)
    void syncDevice()
  } catch (e) {
    console.error('sign-in failed', e)
    alert('Sign-in did not go through. Please try again.')
  }
}
/** Renders Google's own sign-in button into `el` on authorized production origins; skips silently on local dev to keep console clean. */
export async function renderSignIn(el: HTMLElement, text: 'signin_with' | 'continue_with' = 'signin_with') {
  const host = typeof location !== 'undefined' ? location.hostname : ''
  const allowed = host === 'urja.athrv.dev' || host === 'urja.thapar.edu' || import.meta.env.VITE_ENABLE_GIS === '1'
  if (!allowed) { el.innerHTML = ''; return }
  await loadGis()
  el.innerHTML = ''
  window.google!.accounts.id.renderButton(el, { theme: 'filled_black', shape: 'pill', size: 'large', text, logo_alignment: 'left' })
}

/** Upload what this device already holds: sports picked on the Register page become registrations. */
export async function syncDevice() {
  if (!getSession()) return
  try {
    const raw = localStorage.getItem('urja2027:interest')
    const rec = raw ? JSON.parse(raw) as { sports?: string[] } : null
    for (const sportId of rec?.sports ?? []) await api('/v1/registrations', { method: 'POST', body: JSON.stringify({ sportId, members: [] }) })
  } catch (e) { console.warn('sync skipped', e) }
}
