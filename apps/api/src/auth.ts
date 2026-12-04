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

/** The signed-in user when a valid bearer is present, else null (public routes that personalise, e.g. the leaderboard). */
export async function optionalUser(c: Context<AppEnv>): Promise<SessionUser | null> {
  const token = c.req.header('authorization')?.replace(/^Bearer\s+/i, '')
  const claims = token ? await verifySession(token, c.env.SESSION_SECRET).catch(() => null) : null
  if (!claims) return null
  return (await c.env.DB.prepare('SELECT id, email, name, role FROM users WHERE id = ?').bind(claims.sub).first<SessionUser>()) ?? null
}

// ---- the signed QR pass ----
// payload = `${userId}.${exp}` (unix seconds); sig = HMAC-SHA256(SESSION_SECRET + ':' + pass_secret, payload);
// token = b64url(payload) + '.' + b64url(sig). The QR encodes `urja:pass:v1:<token>`.
export async function passSign(userId: string, exp: number, key: string) {
  const payload = `${userId}.${exp}`
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(key), enc.encode(payload))
  return `${b64url(enc.encode(payload))}.${b64url(sig)}`
}
/** Verifies a pass token in constant time (crypto.subtle.verify). Returns the holder and expiry, or null if forged. */
export async function passVerify(token: string, keyFor: (userId: string) => Promise<string | null>): Promise<{ userId: string; exp: number } | null> {
  const [p, s] = token.split('.')
  if (!p || !s) return null
  let payload: string, sig: Uint8Array
  try { payload = new TextDecoder().decode(unb64url(p)); sig = unb64url(s) } catch { return null }
  const dot = payload.lastIndexOf('.')
  const userId = payload.slice(0, dot), exp = Number(payload.slice(dot + 1))
  if (dot <= 0 || !Number.isInteger(exp)) return null
  const key = await keyFor(userId)
  if (!key) return null
  return (await crypto.subtle.verify('HMAC', await hmacKey(key), sig, enc.encode(payload))) ? { userId, exp } : null
}
