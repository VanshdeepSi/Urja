// URJA 2027 API (Cloudflare Worker + D1). Every route is declared with a Zod schema, which validates requests and
// generates the OpenAPI contract (/v1/openapi.json) that the website and the Flutter app are typed from.
import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { cors } from 'hono/cors'
import type { AppEnv, Role } from './env'
import { requireUser, signSession, verifyGoogleIdToken } from './auth'

const app = new OpenAPIHono<AppEnv>({
  defaultHook: (r, c) => { if (!r.success) return c.json({ error: 'invalid_request', issues: r.error.issues.map(i => ({ path: i.path.join('.'), message: i.message })) }, 400) },
})
app.use('*', async (c, next) => cors({ origin: c.env.ALLOWED_ORIGINS.split(','), allowHeaders: ['Authorization', 'Content-Type'], maxAge: 600 })(c, next))
app.onError((err, c) => { console.error(err); return c.json({ error: 'server_error' }, 500) })
const now = () => new Date().toISOString()
const uuid = () => crypto.randomUUID()

// ---------------------------------------------------------------- schemas
const Err = z.object({ error: z.string() }).openapi('Error')
const Sport = z.object({ id: z.string(), name: z.string(), kind: z.enum(['team', 'individual', 'both']), venue: z.string(), blurb: z.string() }).openapi('Sport')
const Fixture = z.object({
  id: z.string(), sportId: z.string(), stage: z.string(), home: z.string().nullable(), away: z.string().nullable(), venue: z.string(),
  startsAt: z.string(), status: z.enum(['scheduled', 'live', 'final', 'cancelled']), homeScore: z.number().int(), awayScore: z.number().int(),
  streamUrl: z.string().nullable(), predictable: z.boolean(),
}).openapi('Fixture')
const User = z.object({ id: z.string(), email: z.string(), name: z.string(), avatarUrl: z.string().nullable(), college: z.string().nullable(), isThapar: z.boolean(), role: z.enum(['fan', 'volunteer', 'organiser', 'admin']) }).openapi('User')
const Session = z.object({ token: z.string(), user: User }).openapi('Session')
const Registration = z.object({ id: z.string(), sportId: z.string(), teamName: z.string().nullable(), members: z.array(z.object({ name: z.string(), email: z.string().optional() })), status: z.string(), createdAt: z.string() }).openapi('Registration')
const Prediction = z.object({ fixtureId: z.string(), winner: z.enum(['home', 'away']), margin: z.enum(['1', '2', '3', '4+']).nullable(), locked: z.boolean() }).openapi('Prediction')
const Me = z.object({ user: User, points: z.number().int(), stamps: z.array(z.enum(['aadi', 'virasat', 'udaan', 'vijay'])), registrations: z.array(Registration), predictions: z.array(Prediction) }).openapi('Me')
const bearer = [{ bearer: [] }]
app.openAPIRegistry.registerComponent('securitySchemes', 'bearer', { type: 'http', scheme: 'bearer' })

type Row = Record<string, unknown>
const toFixture = (r: Row) => ({ id: r.id, sportId: r.sport_id, stage: r.stage, home: r.home, away: r.away, venue: r.venue, startsAt: r.starts_at,
  status: r.status, homeScore: r.home_score, awayScore: r.away_score, streamUrl: r.stream_url, predictable: !!r.predictable }) as z.infer<typeof Fixture>
const toUser = (r: Row) => ({ id: r.id, email: r.email, name: r.name, avatarUrl: r.avatar_url ?? null, college: r.college ?? null, isThapar: !!r.is_thapar, role: r.role }) as z.infer<typeof User>
const toReg = (r: Row) => ({ id: r.id, sportId: r.sport_id, teamName: r.team_name ?? null, members: JSON.parse(String(r.members ?? '[]')), status: r.status, createdAt: r.created_at }) as z.infer<typeof Registration>

// ---------------------------------------------------------------- public
app.get('/v1/health', c => c.json({ ok: true, env: c.env.ENVIRONMENT, at: now() }))

app.openapi(createRoute({ method: 'get', path: '/v1/sports', tags: ['public'], responses: { 200: { description: 'All sports', content: { 'application/json': { schema: z.array(Sport) } } } } }), async c => {
  const { results } = await c.env.DB.prepare('SELECT id, name, kind, venue, blurb FROM sports ORDER BY sort').all<z.infer<typeof Sport>>()
  return c.json(results, 200)
})

app.openapi(createRoute({
  method: 'get', path: '/v1/fixtures', tags: ['public'],
  request: { query: z.object({ status: z.enum(['scheduled', 'live', 'final']).optional() }) },
  responses: { 200: { description: 'Fixtures by start time', content: { 'application/json': { schema: z.array(Fixture) } } } },
}), async c => {
  const { status } = c.req.valid('query')
  const q = status ? c.env.DB.prepare('SELECT * FROM fixtures WHERE status = ? ORDER BY starts_at').bind(status) : c.env.DB.prepare("SELECT * FROM fixtures WHERE status != 'cancelled' ORDER BY starts_at")
  const { results } = await q.all<Row>()
  return c.json(results.map(toFixture), 200)
})

app.openapi(createRoute({
  method: 'get', path: '/v1/fixtures/{id}', tags: ['public'], request: { params: z.object({ id: z.string() }) },
  responses: { 200: { description: 'One fixture', content: { 'application/json': { schema: Fixture } } }, 404: { description: 'Not found', content: { 'application/json': { schema: Err } } } },
}), async c => {
  const r = await c.env.DB.prepare('SELECT * FROM fixtures WHERE id = ?').bind(c.req.valid('param').id).first<Row>()
  return r ? c.json(toFixture(r), 200) : c.json({ error: 'not_found' }, 404)
})

app.openapi(createRoute({
  method: 'post', path: '/v1/messages', tags: ['public'],
  request: { body: { content: { 'application/json': { schema: z.object({ name: z.string().min(1).max(80), email: z.string().email(), topic: z.string().max(40), body: z.string().min(5).max(3000) }) } } } },
  responses: { 201: { description: 'Stored', content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } } } },
}), async c => {
  const m = c.req.valid('json')
  await c.env.DB.prepare('INSERT INTO messages (name, email, topic, body) VALUES (?, ?, ?, ?)').bind(m.name, m.email, m.topic, m.body).run()
  return c.json({ ok: true }, 201)
})

// ---------------------------------------------------------------- auth
async function upsertUser(c: { env: AppEnv['Bindings'] }, p: { sub: string; email: string; name: string; picture?: string }) {
  const isThapar = p.email.endsWith('@thapar.edu') ? 1 : 0
  await c.env.DB.prepare(`INSERT INTO users (id, google_sub, email, name, avatar_url, is_thapar, college, pass_secret) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(google_sub) DO UPDATE SET email = excluded.email, name = excluded.name, avatar_url = excluded.avatar_url, is_thapar = excluded.is_thapar`)
    .bind(uuid(), p.sub, p.email, p.name, p.picture ?? null, isThapar, isThapar ? 'Thapar Institute of Engineering & Technology' : null, uuid()).run()
  return (await c.env.DB.prepare('SELECT * FROM users WHERE google_sub = ?').bind(p.sub).first<Row>())!
}

app.openapi(createRoute({
  method: 'post', path: '/v1/auth/google', tags: ['auth'],
  request: { body: { content: { 'application/json': { schema: z.object({ idToken: z.string() }) } } } },
  responses: { 200: { description: 'Signed in', content: { 'application/json': { schema: Session } } }, 401: { description: 'Rejected', content: { 'application/json': { schema: Err } } } },
}), async c => {
  const ids = c.env.GOOGLE_CLIENT_IDS.split(',').filter(Boolean)
  let profile
  try { profile = await verifyGoogleIdToken(c.req.valid('json').idToken, ids) } catch { return c.json({ error: 'invalid_google_token' }, 401) }
  const row = await upsertUser(c, profile)
  const user = toUser(row)
  return c.json({ token: await signSession({ id: user.id, email: user.email, name: user.name, role: user.role as Role }, c.env.SESSION_SECRET), user }, 200)
})

// development only: sign in as a test user without Google (disabled everywhere else)
app.post('/v1/auth/dev', async c => {
  if (c.env.ENVIRONMENT !== 'development') return c.json({ error: 'not_found' }, 404)
  const b = await c.req.json<{ email?: string; name?: string; role?: Role }>().catch(() => ({} as { email?: string; name?: string; role?: Role }))
  const email = (b.email ?? 'dev@thapar.edu').toLowerCase()
  const row = await upsertUser(c, { sub: `dev:${email}`, email, name: b.name ?? 'Dev User' })
  if (b.role) await c.env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(b.role, row.id).run()
  const user = toUser({ ...row, role: b.role ?? row.role })
  return c.json({ token: await signSession({ id: user.id, email: user.email, name: user.name, role: user.role as Role }, c.env.SESSION_SECRET), user })
})

// ---------------------------------------------------------------- signed in
app.use('/v1/me/*', requireUser()); app.use('/v1/me', requireUser())
app.use('/v1/registrations', requireUser()); app.use('/v1/predictions/*', requireUser())

app.openapi(createRoute({ method: 'get', path: '/v1/me', tags: ['me'], security: bearer, responses: { 200: { description: 'Me', content: { 'application/json': { schema: Me } } } } }), async c => {
  const u = c.get('user'), db = c.env.DB
  const [row, pts, st, regs, preds] = await Promise.all([
    db.prepare('SELECT * FROM users WHERE id = ?').bind(u.id).first<Row>(),
    db.prepare('SELECT COALESCE(SUM(delta), 0) AS p FROM points_ledger WHERE user_id = ?').bind(u.id).first<{ p: number }>(),
    db.prepare('SELECT era FROM stamps WHERE user_id = ?').bind(u.id).all<{ era: 'aadi' | 'virasat' | 'udaan' | 'vijay' }>(),
    db.prepare('SELECT * FROM registrations WHERE user_id = ? ORDER BY created_at').bind(u.id).all<Row>(),
    db.prepare('SELECT fixture_id, winner, margin, locked_at FROM predictions WHERE user_id = ?').bind(u.id).all<Row>(),
  ])
  return c.json({
    user: toUser(row!), points: pts?.p ?? 0, stamps: st.results.map(s => s.era), registrations: regs.results.map(toReg),
    predictions: preds.results.map(p => ({ fixtureId: String(p.fixture_id), winner: p.winner as 'home' | 'away', margin: (p.margin ?? null) as '1' | '2' | '3' | '4+' | null, locked: !!p.locked_at })),
  }, 200)
})

app.openapi(createRoute({
  method: 'post', path: '/v1/registrations', tags: ['me'], security: bearer,
  request: { body: { content: { 'application/json': { schema: z.object({ sportId: z.string(), teamName: z.string().max(60).optional(), members: z.array(z.object({ name: z.string().min(1).max(80), email: z.string().email().optional() })).max(20).default([]) }) } } } },
  responses: { 201: { description: 'Registered', content: { 'application/json': { schema: Registration } } }, 404: { description: 'Unknown sport', content: { 'application/json': { schema: Err } } } },
}), async c => {
  const u = c.get('user'), b = c.req.valid('json')
  if (!(await c.env.DB.prepare('SELECT 1 FROM sports WHERE id = ?').bind(b.sportId).first())) return c.json({ error: 'unknown_sport' }, 404)
  await c.env.DB.prepare(`INSERT INTO registrations (id, user_id, sport_id, team_name, members) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id, sport_id) DO UPDATE SET team_name = excluded.team_name, members = excluded.members`)
    .bind(uuid(), u.id, b.sportId, b.teamName ?? null, JSON.stringify(b.members)).run()
  const r = await c.env.DB.prepare('SELECT * FROM registrations WHERE user_id = ? AND sport_id = ?').bind(u.id, b.sportId).first<Row>()
  return c.json(toReg(r!), 201)
})

app.openapi(createRoute({
  method: 'put', path: '/v1/predictions/{fixtureId}', tags: ['me'], security: bearer,
  request: { params: z.object({ fixtureId: z.string() }), body: { content: { 'application/json': { schema: z.object({ winner: z.enum(['home', 'away']), margin: z.enum(['1', '2', '3', '4+']).nullable().default(null) }) } } } },
  responses: { 200: { description: 'Saved', content: { 'application/json': { schema: Prediction } } }, 404: { description: 'Unknown fixture', content: { 'application/json': { schema: Err } } }, 409: { description: 'Locked at kick-off', content: { 'application/json': { schema: Err } } } },
}), async c => {
  const u = c.get('user'), { fixtureId } = c.req.valid('param'), b = c.req.valid('json')
  const f = await c.env.DB.prepare('SELECT starts_at, status, predictable FROM fixtures WHERE id = ?').bind(fixtureId).first<Row>()
  if (!f || !f.predictable) return c.json({ error: 'not_predictable' }, 404)
  if (f.status !== 'scheduled' || String(f.starts_at) <= now()) return c.json({ error: 'locked' }, 409) // the server clock decides
  await c.env.DB.prepare(`INSERT INTO predictions (user_id, fixture_id, winner, margin) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, fixture_id) DO UPDATE SET winner = excluded.winner, margin = excluded.margin, updated_at = excluded.updated_at`)
    .bind(u.id, fixtureId, b.winner, b.margin).run()
  return c.json({ fixtureId, winner: b.winner, margin: b.margin, locked: false }, 200)
})

// ---------------------------------------------------------------- organisers
app.use('/v1/admin/*', requireUser('organiser'))
app.openapi(createRoute({
  method: 'patch', path: '/v1/admin/fixtures/{id}', tags: ['admin'], security: bearer,
  request: { params: z.object({ id: z.string() }), body: { content: { 'application/json': { schema: z.object({ status: z.enum(['scheduled', 'live', 'final', 'cancelled']).optional(), homeScore: z.number().int().min(0).optional(), awayScore: z.number().int().min(0).optional(), streamUrl: z.string().url().nullable().optional() }) } } } },
  responses: { 200: { description: 'Updated', content: { 'application/json': { schema: Fixture } } }, 404: { description: 'Not found', content: { 'application/json': { schema: Err } } } },
}), async c => {
  const { id } = c.req.valid('param'), b = c.req.valid('json'), u = c.get('user'), db = c.env.DB
  const before = await db.prepare('SELECT * FROM fixtures WHERE id = ?').bind(id).first<Row>()
  if (!before) return c.json({ error: 'not_found' }, 404)
  await db.prepare(`UPDATE fixtures SET status = COALESCE(?, status), home_score = COALESCE(?, home_score), away_score = COALESCE(?, away_score),
    stream_url = CASE WHEN ? THEN ? ELSE stream_url END, updated_at = ? WHERE id = ?`)
    .bind(b.status ?? null, b.homeScore ?? null, b.awayScore ?? null, b.streamUrl !== undefined ? 1 : 0, b.streamUrl ?? null, now(), id).run()
  if (b.homeScore !== undefined || b.awayScore !== undefined) // keep the live timeline
    await db.prepare('INSERT INTO score_events (fixture_id, side, delta, label, by_user) VALUES (?, NULL, 0, ?, ?)').bind(id, `Score ${b.homeScore ?? before.home_score}–${b.awayScore ?? before.away_score}`, u.id).run()
  if (b.status === 'final' && before.status !== 'final') await scorePredictions(db, id)
  return c.json(toFixture((await db.prepare('SELECT * FROM fixtures WHERE id = ?').bind(id).first<Row>())!), 200)
})

/** On the final whistle: lock every pick and award winner (+10) and margin (+15) points exactly once. */
async function scorePredictions(db: D1Database, fixtureId: string) {
  const f = (await db.prepare('SELECT home_score, away_score FROM fixtures WHERE id = ?').bind(fixtureId).first<{ home_score: number; away_score: number }>())!
  const diff = f.home_score - f.away_score
  if (diff === 0) return // a draw: nobody's winner pick is right
  const winner = diff > 0 ? 'home' : 'away', m = Math.abs(diff), margin = m >= 4 ? '4+' : String(m)
  const { results } = await db.prepare('SELECT user_id, winner, margin FROM predictions WHERE fixture_id = ? AND scored = 0').bind(fixtureId).all<{ user_id: string; winner: string; margin: string | null }>()
  const stmts: D1PreparedStatement[] = []
  for (const p of results) {
    if (p.winner === winner) stmts.push(db.prepare("INSERT OR IGNORE INTO points_ledger (user_id, delta, reason, ref) VALUES (?, 10, 'winner', ?)").bind(p.user_id, fixtureId))
    if (p.winner === winner && p.margin === margin) stmts.push(db.prepare("INSERT OR IGNORE INTO points_ledger (user_id, delta, reason, ref) VALUES (?, 15, 'margin', ?)").bind(p.user_id, fixtureId))
  }
  stmts.push(db.prepare('UPDATE predictions SET scored = 1, locked_at = COALESCE(locked_at, ?) WHERE fixture_id = ?').bind(now(), fixtureId))
  await db.batch(stmts)
}

// ---------------------------------------------------------------- contract
app.doc31('/v1/openapi.json', c => ({ openapi: '3.1.0', info: { title: 'URJA 2027 API', version: '1.0.0' }, servers: [{ url: new URL(c.req.url).origin }] }))

export default app
