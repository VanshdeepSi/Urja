// Google Identity Services supplies the ID token. The API verifies it and returns the URJA session.
import { useSyncExternalStore } from 'react'
import { API_BASE } from './apiBase'

const GOOGLE_CLIENT_ID = '556131763938-4hjd601fpt5kfe92ctt2varslql06oso.apps.googleusercontent.com'

export interface SessionUser { id: string; email: string; name: string; avatarUrl: string | null; college: string | null; isThapar: boolean; role: string }
export interface Session { token: string; user: SessionUser }
const KEY = 'urja.session'
const listeners = new Set<() => void>()

function readSession(): Session | null {
  try { const v = localStorage.getItem(KEY); return v ? JSON.parse(v) as Session : null } catch { return null }
}
let session = readSession()
function notifySession() { listeners.forEach(f => f()) }
function setSession(s: Session | null) {
  session = s
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY) } catch { /* storage blocked */ }
  notifySession()
}
function subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } }
function getSession() { return session }
export function useSession() { return useSyncExternalStore(subscribe, getSession) }
export function signOut() { setSession(null); window.google?.accounts.id.disableAutoSelect() }

window.addEventListener('storage', e => {
  if (e.key !== null && e.key !== KEY) return
  session = readSession()
  notifySession()
})
window.addEventListener('pageshow', e => {
  if (e.persisted) {
    session = readSession()
    notifySession()
  }
})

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
    const unavailable = () => { s.remove(); gis = null; reject(new Error('google_unavailable')) }
    s.onload = () => {
      try {
        window.google!.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onCredential, ux_mode: 'popup', auto_select: false, use_fedcm_for_prompt: true })
        resolve()
      } catch {
        unavailable()
      }
    }
    s.onerror = unavailable
    document.head.appendChild(s)
  })
  return gis
}
async function onCredential({ credential }: { credential: string }) {
  try {
    const res = await fetch(`${API_BASE}/v1/auth/google`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idToken: credential }),
    })
    if (!res.ok) throw new Error(`Google login failed (${res.status})`)
    setSession(await res.json() as Session)
  } catch (e) {
    console.error('Google login failed', e)
    alert('Could not log in. Please try again.')
  }
}
export async function renderSignIn(el: HTMLElement) {
  await loadGis()
  if (!el.isConnected) return
  el.replaceChildren()
  window.google!.accounts.id.renderButton(el, { theme: 'filled_black', shape: 'pill', size: 'large', text: 'continue_with', logo_alignment: 'left' })
}

export function canManage(role?: string) {
  return role === 'admin' || role === 'organiser'
}

// Only used against the local development Worker.
export async function localLogin(role: 'fan' | 'organiser') {
  if (!import.meta.env.DEV) return
  const response = await fetch(API_BASE + '/v1/auth/dev', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(role === 'fan' ? {} : { email: 'desk@example.invalid', name: 'Match desk', role }),
  })
  if (!response.ok) throw new Error('Development login unavailable')
  setSession(await response.json())
}
