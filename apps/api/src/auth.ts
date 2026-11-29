// Authentication: "Sign in with Google" on the website and in the Flutter app both send Google's ID token here.
// We verify it (RS256 against Google's published keys), upsert the user, and issue our own short session token
// (HS256, 30 days) that both clients send as `Authorization: Bearer <token>`.
import type { Context, Next } from 'hono'
import type { AppEnv, Role, SessionUser } from './env'

const enc = new TextEncoder()
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const json64 = (o: unknown) => b64url(enc.encode(JSON.stringify(o)))

// ---- our session tokens ----
async function hmacKey(secret: string) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}
export async function signSession(user: SessionUser, secret: string, days = 30) {
  const now = Math.floor(Date.now() / 1000)
  const body = `${json64({ alg: 'HS256', typ: 'JWT' })}.${json64({ sub: user.id, role: user.role, iat: now, exp: now + days * 86400 })}`
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body))
  return `${body}.${b64url(sig)}`
}
export async function verifySession(token: string, secret: string): Promise<{ sub: string; role: Role } | null> {
  const [h, p, s] = token.split('.')
  if (!h || !p || !s) return null
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), unb64url(s), enc.encode(`${h}.${p}`))
  if (!ok) return null
  const claims = JSON.parse(new TextDecoder().decode(unb64url(p)))
  if (typeof claims.exp !== 'number' || claims.exp < Date.now() / 1000) return null
  return { sub: claims.sub, role: claims.role }
}

// ---- Google ID tokens ----
let jwks: { keys: (JsonWebKey & { kid: string })[]; until: number } | null = null
async function googleKeys() {
  if (jwks && jwks.until > Date.now()) return jwks.keys
  const res = await fetch('https://www.googleapis.com/oauth2/v3/certs')
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 3600)
  jwks = { keys: ((await res.json()) as { keys: (JsonWebKey & { kid: string })[] }).keys, until: Date.now() + maxAge * 1000 }
  return jwks.keys
}
export interface GoogleProfile { sub: string; email: string; name: string; picture?: string }
export async function verifyGoogleIdToken(idToken: string, clientIds: string[]): Promise<GoogleProfile> {
  const [h, p, s] = idToken.split('.')
  if (!h || !p || !s) throw new Error('malformed token')
  const header = JSON.parse(new TextDecoder().decode(unb64url(h)))
  const jwk = (await googleKeys()).find(k => k.kid === header.kid)
  if (!jwk) throw new Error('unknown signing key')
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64url(s), enc.encode(`${h}.${p}`)))) throw new Error('bad signature')
  const c = JSON.parse(new TextDecoder().decode(unb64url(p)))
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(c.iss)) throw new Error('wrong issuer')
  if (!clientIds.includes(c.aud)) throw new Error('wrong audience')
  if (c.exp < Date.now() / 1000) throw new Error('expired')
  if (!c.email_verified) throw new Error('email not verified')
  return { sub: c.sub, email: String(c.email).toLowerCase(), name: c.name ?? c.email, picture: c.picture }
}

// ---- middleware ----
const RANK: Record<Role, number> = { fan: 0, volunteer: 1, organiser: 2, admin: 3 }
export function requireUser(min: Role = 'fan') {
  return async (c: Context<AppEnv>, next: Next) => {
    const token = c.req.header('authorization')?.replace(/^Bearer\s+/i, '')
    const claims = token ? await verifySession(token, c.env.SESSION_SECRET) : null
    if (!claims) return c.json({ error: 'sign_in_required' }, 401)
    // roles are re-read from the database so a demotion takes effect immediately
    const row = await c.env.DB.prepare('SELECT id, email, name, role FROM users WHERE id = ?').bind(claims.sub).first<SessionUser>()
    if (!row) return c.json({ error: 'sign_in_required' }, 401)
    if (RANK[row.role] < RANK[min]) return c.json({ error: 'forbidden' }, 403)
    c.set('user', row)
    await next()
  }
}
