// URJA 2027 API (Cloudflare Worker + D1). Every route is declared with a Zod schema, which validates requests and
// generates the OpenAPI contract (/v1/openapi.json) that the website and the Flutter app are typed from.
import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { cors } from 'hono/cors'
import type { AppEnv, Role } from './env'
import { optionalUser, passSign, passVerify, requireUser, signSession, verifyGoogleIdToken } from './auth'

const app = new OpenAPIHono<AppEnv>({
  defaultHook: (r, c) => { if (!r.success) return c.json({ error: 'invalid_request', issues: r.error.issues.map(i => ({ path: i.path.join('.'), message: i.message })) }, 400) },
})
app.use('*', async (c, next) => {
  const allowed = c.env.ALLOWED_ORIGINS.split(',')
  // development: any local port (parallel app builds during QA); staging/production: the listed origins only
  const origin = c.env.ENVIRONMENT === 'development' ? (o: string) => (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o) || allowed.includes(o) ? o : null) : allowed
  return cors({ origin, allowHeaders: ['Authorization', 'Content-Type', 'If-None-Match'], exposeHeaders: ['ETag'], allowMethods: ['GET', 'HEAD', 'PUT', 'POST', 'DELETE', 'PATCH'], maxAge: 600 })(c, next)
})
app.onError((err, c) => { console.error(err); return c.json({ error: 'server_error' }, 500) })
const now = () => new Date().toISOString()
const uuid = () => crypto.randomUUID()
const ERAS = ['aadi', 'virasat', 'udaan', 'vijay'] as const
type Era = typeof ERAS[number]

// ---------------------------------------------------------------- schemas
const Err = z.object({ error: z.string() }).openapi('Error')
const Sport = z.object({ id: z.string(), name: z.string(), kind: z.enum(['team', 'individual', 'both']), venue: z.string(), blurb: z.string() }).openapi('Sport')
const Fixture = z.object({
  id: z.string(), sportId: z.string(), stage: z.string(), home: z.string().nullable(), away: z.string().nullable(), venue: z.string(),
  startsAt: z.string(), status: z.enum(['scheduled', 'live', 'final', 'cancelled']), homeScore: z.number().int(), awayScore: z.number().int(),
  streamUrl: z.string().nullable(), predictable: z.boolean(), updatedAt: z.string(),
}).openapi('Fixture')
const User = z.object({ id: z.string(), email: z.string(), name: z.string(), avatarUrl: z.string().nullable(), college: z.string().nullable(), isThapar: z.boolean(), role: z.enum(['fan', 'volunteer', 'organiser', 'admin']) }).openapi('User')
const Session = z.object({ token: z.string(), user: User }).openapi('Session')
const Registration = z.object({ id: z.string(), sportId: z.string(), teamName: z.string().nullable(), members: z.array(z.object({ name: z.string(), email: z.string().optional() })), status: z.string(), createdAt: z.string() }).openapi('Registration')
const Margin = z.enum(['1', '2', '3', '4+'])
const Prediction = z.object({
  fixtureId: z.string(), winner: z.enum(['home', 'away']), margin: Margin.nullable(), locked: z.boolean(),
  outcome: z.enum(['pending', 'won', 'lost']), earned: z.object({ winner: z.number().int(), margin: z.number().int() }),
  scoredAt: z.string().nullable(), updatedAt: z.string(),
}).openapi('Prediction')
const Me = z.object({ user: User, points: z.number().int(), stamps: z.array(z.enum(ERAS)), registrations: z.array(Registration), predictions: z.array(Prediction) }).openapi('Me')
const LiveFixture = z.object({ id: z.string(), status: z.enum(['scheduled', 'live', 'final']), homeScore: z.number().int(), awayScore: z.number().int(), lastEventId: z.number().int().nullable(), updatedAt: z.string() }).openapi('LiveFixture')
const Live = z.object({ serverNow: z.string(), liveCount: z.number().int(), fixtures: z.array(LiveFixture) }).openapi('Live')
const ScoreEvent = z.object({ id: z.number().int(), side: z.enum(['home', 'away']).nullable(), delta: z.number().int(), label: z.string().nullable(), at: z.string(), homeScore: z.number().int(), awayScore: z.number().int() }).openapi('ScoreEvent')
const Pass = z.object({ token: z.string(), expiresAt: z.string(), serverNow: z.string(), stamps: z.array(z.object({ era: z.enum(ERAS), at: z.string() })) }).openapi('Pass')
const PointsEntry = z.object({ id: z.number().int(), delta: z.number().int(), reason: z.enum(['winner', 'margin', 'checkin', 'stamp', 'redeem', 'adjustment']), ref: z.string().nullable(), refLabel: z.string().nullable(), at: z.string() }).openapi('PointsEntry')
const Points = z.object({ total: z.number().int(), entries: z.array(PointsEntry) }).openapi('Points')
const LeaderEntry = z.object({ rank: z.number().int(), displayName: z.string(), college: z.string().nullable(), points: z.number().int(), isMe: z.boolean() }).openapi('LeaderEntry')
const Leaderboard = z.object({
  updatedAt: z.string().openapi({ description: 'When this ranking was computed (the response time)' }),
  lastAwardAt: z.string().nullable().openapi({ description: 'When points were last awarded to anyone' }),
  total: z.number().int(), entries: z.array(LeaderEntry), me: z.object({ rank: z.number().int().nullable(), points: z.number().int() }).nullable() }).openapi('Leaderboard')
const bearer = [{ bearer: [] }]
app.openAPIRegistry.registerComponent('securitySchemes', 'bearer', { type: 'http', scheme: 'bearer' })
const json = <T extends z.ZodTypeAny>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } })

type Row = Record<string, unknown>
const toFixture = (r: Row) => ({ id: r.id, sportId: r.sport_id, stage: r.stage, home: r.home, away: r.away, venue: r.venue, startsAt: r.starts_at,
  status: r.status, homeScore: r.home_score, awayScore: r.away_score, streamUrl: r.stream_url ?? null, predictable: !!r.predictable, updatedAt: r.updated_at }) as z.infer<typeof Fixture>
const toUser = (r: Row) => ({ id: r.id, email: r.email, name: r.name, avatarUrl: r.avatar_url ?? null, college: r.college ?? null, isThapar: !!r.is_thapar, role: r.role }) as z.infer<typeof User>
const toReg = (r: Row) => ({ id: r.id, sportId: r.sport_id, teamName: r.team_name ?? null, members: JSON.parse(String(r.members ?? '[]')), status: r.status, createdAt: r.created_at }) as z.infer<typeof Registration>
const toEvent = (r: Row) => ({ id: Number(r.id), side: (r.side ?? null) as 'home' | 'away' | null, delta: Number(r.delta), label: (r.label ?? null) as string | null, at: String(r.at), homeScore: Number(r.home_run ?? 0), awayScore: Number(r.away_run ?? 0) })
/** "Aarav Mehta" → "Aarav M." (the leaderboard and the volunteer scanner never show full names or emails) */
const displayName = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'Fan'
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`
}
// the pick lock: the server clock decides (a pick is locked once the match is no longer scheduled or has started)
const LOCKED_SQL = `(p.locked_at IS NOT NULL OR f.status != 'scheduled' OR f.starts_at <= ?)`
const PRED_SELECT = `SELECT p.fixture_id, p.winner, p.margin, p.scored, p.updated_at, p.locked_at, ${LOCKED_SQL} AS locked,
    COALESCE((SELECT SUM(delta) FROM points_ledger l WHERE l.user_id = p.user_id AND l.ref = p.fixture_id AND l.reason = 'winner'), 0) AS e_winner,
    COALESCE((SELECT SUM(delta) FROM points_ledger l WHERE l.user_id = p.user_id AND l.ref = p.fixture_id AND l.reason = 'margin'), 0) AS e_margin,
    (SELECT MAX(at) FROM points_ledger l WHERE l.user_id = p.user_id AND l.ref = p.fixture_id AND l.reason IN ('winner', 'margin')) AS awarded_at,
    f.updated_at AS f_updated
  FROM predictions p JOIN fixtures f ON f.id = p.fixture_id`
const toPrediction = (p: Row) => {
  const scored = !!p.scored, ew = Number(p.e_winner ?? 0), em = Number(p.e_margin ?? 0)
  return {
    fixtureId: String(p.fixture_id), winner: p.winner as 'home' | 'away', margin: (p.margin ?? null) as z.infer<typeof Margin> | null, locked: !!p.locked,
    outcome: (scored ? (ew > 0 ? 'won' : 'lost') : 'pending') as 'pending' | 'won' | 'lost', earned: { winner: ew, margin: em },
    scoredAt: scored ? String(p.awarded_at ?? p.locked_at ?? p.f_updated) : null, updatedAt: String(p.updated_at),
  }
}

// ---------------------------------------------------------------- public
app.get('/v1/health', c => c.json({ ok: true, env: c.env.ENVIRONMENT, at: now() }))

app.openapi(createRoute({ method: 'get', path: '/v1/sports', tags: ['public'], responses: { 200: json(z.array(Sport), 'All sports') } }), async c => {
  const { results } = await c.env.DB.prepare('SELECT id, name, kind, venue, blurb FROM sports ORDER BY sort').all<z.infer<typeof Sport>>()
  return c.json(results, 200)
})

app.openapi(createRoute({
  method: 'get', path: '/v1/fixtures', tags: ['public'],
  request: { query: z.object({ status: z.enum(['scheduled', 'live', 'final', 'cancelled']).optional(), include: z.enum(['cancelled']).optional().openapi({ description: 'include=cancelled adds cancelled fixtures (hidden by default)' }) }) },
  responses: { 200: json(z.array(Fixture), 'Fixtures by start time') },
}), async c => {
  const { status, include } = c.req.valid('query')
  const q = status ? c.env.DB.prepare('SELECT * FROM fixtures WHERE status = ? ORDER BY starts_at, id').bind(status)
    : include === 'cancelled' ? c.env.DB.prepare('SELECT * FROM fixtures ORDER BY starts_at, id')
    : c.env.DB.prepare("SELECT * FROM fixtures WHERE status != 'cancelled' ORDER BY starts_at, id")
  const { results } = await q.all<Row>()
  return c.json(results.map(toFixture), 200)
})

app.openapi(createRoute({
  method: 'get', path: '/v1/fixtures/{id}', tags: ['public'], request: { params: z.object({ id: z.string() }) },
  responses: { 200: json(Fixture, 'One fixture'), 404: json(Err, 'Not found') },
}), async c => {
  const r = await c.env.DB.prepare('SELECT * FROM fixtures WHERE id = ?').bind(c.req.valid('param').id).first<Row>()
  return r ? c.json(toFixture(r), 200) : c.json({ error: 'not_found' }, 404)
})

// The live ticker the app polls (every 10 s while something is live). Tiny, and a 304 when nothing changed.
app.openapi(createRoute({
  method: 'get', path: '/v1/live', tags: ['public'],
  request: { headers: z.object({ 'if-none-match': z.string().optional() }) },
  responses: { 200: json(Live, 'Status and score of every non-cancelled fixture'), 304: { description: 'Unchanged since the ETag' } },
}), async c => {
  const db = c.env.DB
  const tag = await db.prepare(`SELECT (SELECT COUNT(*) FROM fixtures WHERE status != 'cancelled') AS n, (SELECT MAX(updated_at) FROM fixtures) AS u,
    (SELECT MAX(id) FROM score_events) AS e`).first<{ n: number; u: string | null; e: number | null }>()
  const etag = `W/"${tag?.n ?? 0}-${tag?.u ?? ''}-${tag?.e ?? 0}"`
  c.header('ETag', etag); c.header('Cache-Control', 'no-cache')
  if (c.req.header('if-none-match') === etag) return c.body(null, 304)
  const { results } = await db.prepare(`SELECT f.id, f.status, f.home_score, f.away_score, f.updated_at, (SELECT MAX(e.id) FROM score_events e WHERE e.fixture_id = f.id) AS last_event_id
    FROM fixtures f WHERE f.status != 'cancelled' ORDER BY f.starts_at, f.id`).all<Row>()
  const fixtures = results.map(r => ({ id: String(r.id), status: r.status as 'scheduled' | 'live' | 'final', homeScore: Number(r.home_score), awayScore: Number(r.away_score),
    lastEventId: r.last_event_id == null ? null : Number(r.last_event_id), updatedAt: String(r.updated_at) }))
  return c.json({ serverNow: now(), liveCount: fixtures.filter(f => f.status === 'live').length, fixtures }, 200)
})

const EVENTS_SQL = `SELECT * FROM (SELECT id, side, delta, label, at,
    SUM(CASE WHEN side = 'home' THEN delta ELSE 0 END) OVER (ORDER BY id) AS home_run,
    SUM(CASE WHEN side = 'away' THEN delta ELSE 0 END) OVER (ORDER BY id) AS away_run
  FROM score_events WHERE fixture_id = ?)`
app.openapi(createRoute({
  method: 'get', path: '/v1/fixtures/{id}/events', tags: ['public'],
  request: { params: z.object({ id: z.string() }), query: z.object({ after: z.coerce.number().int().min(0).optional(), limit: z.coerce.number().int().min(1).max(100).default(100) }) },
  responses: { 200: json(z.object({ fixture: Fixture, events: z.array(ScoreEvent) }), 'The score timeline, newest first, with the running score after each event'), 404: json(Err, 'Not found') },
}), async c => {
  const { id } = c.req.valid('param'), { after, limit } = c.req.valid('query'), db = c.env.DB
  const f = await db.prepare('SELECT * FROM fixtures WHERE id = ?').bind(id).first<Row>()
  if (!f) return c.json({ error: 'not_found' }, 404)
  const { results } = await db.prepare(`${EVENTS_SQL} WHERE id > ? ORDER BY id DESC LIMIT ?`).bind(id, after ?? 0, limit).all<Row>()
  return c.json({ fixture: toFixture(f), events: results.map(toEvent) }, 200)
})

app.openapi(createRoute({
  method: 'get', path: '/v1/leaderboard', tags: ['public'],
  request: { query: z.object({ limit: z.coerce.number().int().min(1).max(100).default(50) }) },
  responses: { 200: json(Leaderboard, 'Ranked by points; display names only, never emails') },
}), async c => {
  const { limit } = c.req.valid('query'), db = c.env.DB
  const viewer = await optionalUser(c)
  const RANKED = `WITH t AS (SELECT user_id, SUM(delta) AS points, MAX(at) AS last_at FROM points_ledger GROUP BY user_id HAVING SUM(delta) > 0),
    r AS (SELECT t.user_id, t.points, t.last_at, RANK() OVER (ORDER BY t.points DESC, t.last_at ASC) AS rank FROM t)`
  const [top, total, updated, mine] = await Promise.all([
    db.prepare(`${RANKED} SELECT r.rank, r.points, r.user_id, u.name, u.college FROM r JOIN users u ON u.id = r.user_id ORDER BY r.rank, u.name LIMIT ?`).bind(limit).all<Row>(),
    db.prepare(`${RANKED} SELECT COUNT(*) AS n FROM r`).first<{ n: number }>(),
    db.prepare('SELECT MAX(at) AS at FROM points_ledger').first<{ at: string | null }>(),
    viewer ? db.prepare(`SELECT (SELECT COALESCE(SUM(delta), 0) FROM points_ledger WHERE user_id = ?1) AS points,
      (${RANKED} SELECT rank FROM r WHERE user_id = ?1) AS rank`).bind(viewer.id).first<{ points: number; rank: number | null }>() : Promise.resolve(null),
  ])
  c.header('Cache-Control', viewer ? 'private, no-cache' : 'public, max-age=30')
  return c.json({
    updatedAt: now(), lastAwardAt: updated?.at ?? null, total: total?.n ?? 0,
    entries: top.results.map(r => ({ rank: Number(r.rank), displayName: displayName(String(r.name)), college: (r.college ?? null) as string | null, points: Number(r.points), isMe: !!viewer && r.user_id === viewer.id })),
    me: viewer ? { rank: mine?.rank == null ? null : Number(mine.rank), points: Number(mine?.points ?? 0) } : null,
  }, 200)
})

app.openapi(createRoute({
  method: 'post', path: '/v1/messages', tags: ['public'],
  request: { body: { content: { 'application/json': { schema: z.object({ name: z.string().min(1).max(80), email: z.string().email(), topic: z.string().max(40), body: z.string().min(5).max(3000) }) } } } },
  responses: { 201: json(z.object({ ok: z.boolean() }), 'Stored') },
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
  responses: { 200: json(Session, 'Signed in'), 401: json(Err, 'Rejected') },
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
  const existing = await c.env.DB.prepare('SELECT name FROM users WHERE google_sub = ?').bind(`dev:${email}`).first<{ name: string }>()
  const row = await upsertUser(c, { sub: `dev:${email}`, email, name: b.name ?? existing?.name ?? 'Dev User' })
  if (b.role) await c.env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(b.role, row.id).run()
  const user = toUser({ ...row, role: b.role ?? row.role })
  return c.json({ token: await signSession({ id: user.id, email: user.email, name: user.name, role: user.role as Role }, c.env.SESSION_SECRET), user })
})

// ---------------------------------------------------------------- signed in
app.use('/v1/me/*', requireUser()); app.use('/v1/me', requireUser())
app.use('/v1/registrations', requireUser()); app.use('/v1/registrations/*', requireUser()); app.use('/v1/predictions/*', requireUser())

app.openapi(createRoute({ method: 'get', path: '/v1/me', tags: ['me'], security: bearer, responses: { 200: json(Me, 'Me') } }), async c => {
  const u = c.get('user'), db = c.env.DB
  const [row, pts, st, regs, preds] = await Promise.all([
    db.prepare('SELECT * FROM users WHERE id = ?').bind(u.id).first<Row>(),
    db.prepare('SELECT COALESCE(SUM(delta), 0) AS p FROM points_ledger WHERE user_id = ?').bind(u.id).first<{ p: number }>(),
    db.prepare('SELECT era FROM stamps WHERE user_id = ? ORDER BY at').bind(u.id).all<{ era: Era }>(),
    db.prepare('SELECT * FROM registrations WHERE user_id = ? ORDER BY created_at').bind(u.id).all<Row>(),
    db.prepare(`${PRED_SELECT} WHERE p.user_id = ? ORDER BY f.starts_at`).bind(now(), u.id).all<Row>(),
  ])
  return c.json({
    user: toUser(row!), points: pts?.p ?? 0, stamps: st.results.map(s => s.era), registrations: regs.results.map(toReg),
    predictions: preds.results.map(toPrediction),
  }, 200)
})

// The signed QR pass: valid for 60 s, so a screenshot can't be passed around. QR content: urja:pass:v1:<token>
app.openapi(createRoute({ method: 'get', path: '/v1/me/pass', tags: ['me'], security: bearer, responses: { 200: json(Pass, 'A fresh pass token and the stamp card') } }), async c => {
  const u = c.get('user'), db = c.env.DB
  const [row, st] = await Promise.all([
    db.prepare('SELECT pass_secret FROM users WHERE id = ?').bind(u.id).first<{ pass_secret: string }>(),
    db.prepare('SELECT era, at FROM stamps WHERE user_id = ? ORDER BY at').bind(u.id).all<{ era: Era; at: string }>(),
  ])
  const exp = Math.floor(Date.now() / 1000) + 60
  const token = await passSign(u.id, exp, `${c.env.SESSION_SECRET}:${row!.pass_secret}`)
  return c.json({ token, expiresAt: new Date(exp * 1000).toISOString(), serverNow: now(), stamps: st.results }, 200)
})

app.openapi(createRoute({ method: 'get', path: '/v1/me/points', tags: ['me'], security: bearer, responses: { 200: json(Points, 'The points ledger, newest first') } }), async c => {
  const u = c.get('user'), db = c.env.DB
  const { results } = await db.prepare(`SELECT l.id, l.delta, l.reason, l.ref, l.at, f.home, f.away, f.stage FROM points_ledger l
    LEFT JOIN fixtures f ON f.id = l.ref WHERE l.user_id = ? ORDER BY l.at DESC, l.id DESC`).bind(u.id).all<Row>()
  const label = (r: Row): string | null => {
    const ref = r.ref == null ? null : String(r.ref)
    if (ref?.startsWith('stamp:')) return `${ref.slice(6).toUpperCase()} stamp`
    if (r.home && r.away) return `${r.home} vs ${r.away}`
    return r.stage ? String(r.stage) : null
  }
  const entries = results.map(r => ({ id: Number(r.id), delta: Number(r.delta), reason: r.reason as z.infer<typeof PointsEntry>['reason'], ref: (r.ref ?? null) as string | null, refLabel: label(r), at: String(r.at) }))
  return c.json({ total: entries.reduce((s, e) => s + e.delta, 0), entries }, 200)
})

app.openapi(createRoute({
  method: 'post', path: '/v1/registrations', tags: ['me'], security: bearer,
  request: { body: { content: { 'application/json': { schema: z.object({ sportId: z.string(), teamName: z.string().max(60).optional(), members: z.array(z.object({ name: z.string().max(80), email: z.string().email().optional() })).max(20).default([]) }) } } } },
  responses: {
    201: json(Registration, 'Registered'),
    400: json(Err, 'team_required (a team sport needs a team name and at least one player), team_not_allowed (an individual sport takes neither), invalid_member (a blank player name)'),
    404: json(Err, 'Unknown sport'),
  },
}), async c => {
  const u = c.get('user'), b = c.req.valid('json')
  const sport = await c.env.DB.prepare('SELECT kind FROM sports WHERE id = ?').bind(b.sportId).first<{ kind: 'team' | 'individual' | 'both' }>()
  if (!sport) return c.json({ error: 'unknown_sport' }, 404)
  // the server enforces the sport's shape (the app checks too, but any caller must produce an entry organisers can use)
  const teamName = b.teamName?.trim() ? b.teamName.trim() : null
  const members = b.members.map(m => ({ name: m.name.trim(), ...(m.email?.trim() ? { email: m.email.trim().toLowerCase() } : {}) }))
  if (members.some(m => !m.name)) return c.json({ error: 'invalid_member' }, 400)
  const isTeam = teamName != null || members.length > 0
  if (sport.kind === 'team' && (!teamName || members.length === 0)) return c.json({ error: 'team_required' }, 400)
  if (sport.kind === 'individual' && isTeam) return c.json({ error: 'team_not_allowed' }, 400)
  if (sport.kind === 'both' && isTeam && (!teamName || members.length === 0)) return c.json({ error: 'team_required' }, 400)
  // re-registering after a withdrawal starts again as "interested"
  await c.env.DB.prepare(`INSERT INTO registrations (id, user_id, sport_id, team_name, members) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id, sport_id) DO UPDATE SET team_name = excluded.team_name, members = excluded.members,
      status = CASE WHEN registrations.status = 'withdrawn' THEN 'interested' ELSE registrations.status END`)
    .bind(uuid(), u.id, b.sportId, teamName, JSON.stringify(members)).run()
  const r = await c.env.DB.prepare('SELECT * FROM registrations WHERE user_id = ? AND sport_id = ?').bind(u.id, b.sportId).first<Row>()
  return c.json(toReg(r!), 201)
})

app.openapi(createRoute({
  method: 'delete', path: '/v1/registrations/{id}', tags: ['me'], security: bearer, request: { params: z.object({ id: z.string() }) },
  responses: { 200: json(Registration, 'Withdrawn'), 404: json(Err, 'Not yours or unknown') },
}), async c => {
  const u = c.get('user'), { id } = c.req.valid('param'), db = c.env.DB
  const res = await db.prepare("UPDATE registrations SET status = 'withdrawn' WHERE id = ? AND user_id = ?").bind(id, u.id).run()
  if (!res.meta.changes) return c.json({ error: 'not_found' }, 404)
  return c.json(toReg((await db.prepare('SELECT * FROM registrations WHERE id = ?').bind(id).first<Row>())!), 200)
})

const PickParams = z.object({ fixtureId: z.string() })
app.openapi(createRoute({
  method: 'put', path: '/v1/predictions/{fixtureId}', tags: ['me'], security: bearer,
  request: { params: PickParams, body: { content: { 'application/json': { schema: z.object({ winner: z.enum(['home', 'away']), margin: Margin.nullable().default(null) }) } } } },
  responses: { 200: json(Prediction, 'Saved'), 404: json(Err, 'Unknown fixture'), 409: json(Err, 'Locked at kick-off') },
}), async c => {
  const u = c.get('user'), { fixtureId } = c.req.valid('param'), b = c.req.valid('json')
  // a match that has been under way stays locked even if it is set back to 'scheduled' (its picks carry locked_at, and
  // its timeline has events), so nobody can pick after seeing the score
  const f = await c.env.DB.prepare(`SELECT starts_at, status, predictable,
      EXISTS (SELECT 1 FROM predictions q WHERE q.fixture_id = fixtures.id AND q.locked_at IS NOT NULL)
        OR EXISTS (SELECT 1 FROM score_events e WHERE e.fixture_id = fixtures.id) AS started
    FROM fixtures WHERE id = ?`).bind(fixtureId).first<Row>()
  if (!f || !f.predictable) return c.json({ error: 'not_predictable' }, 404)
  if (f.status !== 'scheduled' || String(f.starts_at) <= now() || f.started) return c.json({ error: 'locked' }, 409) // the server clock decides
  const at = now()
  await c.env.DB.prepare(`INSERT INTO predictions (user_id, fixture_id, winner, margin, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id, fixture_id) DO UPDATE SET winner = excluded.winner, margin = excluded.margin, updated_at = excluded.updated_at`)
    .bind(u.id, fixtureId, b.winner, b.margin, at).run()
  return c.json({ fixtureId, winner: b.winner, margin: b.margin, locked: false, outcome: 'pending' as const, earned: { winner: 0, margin: 0 }, scoredAt: null, updatedAt: at }, 200)
})

app.openapi(createRoute({
  method: 'delete', path: '/v1/predictions/{fixtureId}', tags: ['me'], security: bearer, request: { params: PickParams },
  responses: { 204: { description: 'Cleared' }, 404: json(Err, 'No pick'), 409: json(Err, 'Locked at kick-off') },
}), async c => {
  const u = c.get('user'), { fixtureId } = c.req.valid('param'), db = c.env.DB
  const p = await db.prepare(`SELECT ${LOCKED_SQL} AS locked FROM predictions p JOIN fixtures f ON f.id = p.fixture_id WHERE p.user_id = ? AND p.fixture_id = ?`)
    .bind(now(), u.id, fixtureId).first<{ locked: number }>()
  if (!p) return c.json({ error: 'not_found' }, 404)
  if (p.locked) return c.json({ error: 'locked' }, 409)
  await db.prepare('DELETE FROM predictions WHERE user_id = ? AND fixture_id = ?').bind(u.id, fixtureId).run()
  return c.body(null, 204)
})

// ---------------------------------------------------------------- volunteers
app.use('/v1/volunteer/*', requireUser('volunteer'))
app.openapi(createRoute({
  method: 'post', path: '/v1/volunteer/stamps', tags: ['volunteer'], security: bearer,
  request: { body: { content: { 'application/json': { schema: z.object({ token: z.string().min(3).max(400), era: z.enum(ERAS) }) } } } },
  responses: {
    200: json(z.object({ stamped: z.boolean(), holder: z.object({ displayName: z.string() }), stamps: z.array(z.enum(ERAS)) }), 'Stamped (idempotent: stamped=false when the holder already had it)'),
    400: json(Err, 'invalid_pass'), 410: json(Err, 'pass_expired'),
  },
}), async c => {
  const v = c.get('user'), b = c.req.valid('json'), db = c.env.DB
  const token = b.token.replace(/^urja:pass:v1:/, '')
  const claim = await passVerify(token, async userId => {
    const r = await db.prepare('SELECT pass_secret FROM users WHERE id = ?').bind(userId).first<{ pass_secret: string }>()
    return r ? `${c.env.SESSION_SECRET}:${r.pass_secret}` : null
  })
  if (!claim) return c.json({ error: 'invalid_pass' }, 400)
  if (claim.exp + 30 < Date.now() / 1000) return c.json({ error: 'pass_expired' }, 410)
  const [ins] = await db.batch([
    db.prepare('INSERT OR IGNORE INTO stamps (user_id, era, by_user) VALUES (?, ?, ?)').bind(claim.userId, b.era, v.id),
    db.prepare("INSERT OR IGNORE INTO points_ledger (user_id, delta, reason, ref, by_user) VALUES (?, 5, 'checkin', ?, ?)").bind(claim.userId, `stamp:${b.era}`, v.id),
  ])
  const [holder, st] = await Promise.all([
    db.prepare('SELECT name FROM users WHERE id = ?').bind(claim.userId).first<{ name: string }>(),
    db.prepare('SELECT era FROM stamps WHERE user_id = ? ORDER BY at').bind(claim.userId).all<{ era: Era }>(),
  ])
  return c.json({ stamped: (ins.meta.changes ?? 0) > 0, holder: { displayName: displayName(holder?.name ?? '') }, stamps: st.results.map(s => s.era) }, 200)
})

// ---------------------------------------------------------------- organisers
app.use('/v1/admin/*', requireUser('organiser'))
app.openapi(createRoute({
  method: 'patch', path: '/v1/admin/fixtures/{id}', tags: ['admin'], security: bearer,
  request: { params: z.object({ id: z.string() }), body: { content: { 'application/json': { schema: z.object({ status: z.enum(['scheduled', 'live', 'final', 'cancelled']).optional(), homeScore: z.number().int().min(0).optional(), awayScore: z.number().int().min(0).optional(), streamUrl: z.string().url().nullable().optional(), label: z.string().max(40).optional() }) } } } },
  responses: { 200: json(Fixture, 'Updated'), 404: json(Err, 'Not found') },
}), async c => {
  const { id } = c.req.valid('param'), b = c.req.valid('json'), u = c.get('user'), db = c.env.DB
  const before = await db.prepare('SELECT * FROM fixtures WHERE id = ?').bind(id).first<Row>()
  if (!before) return c.json({ error: 'not_found' }, 404)
  const stmts: D1PreparedStatement[] = [db.prepare(`UPDATE fixtures SET status = COALESCE(?, status), home_score = COALESCE(?, home_score), away_score = COALESCE(?, away_score),
    stream_url = CASE WHEN ? THEN ? ELSE stream_url END, updated_at = ? WHERE id = ?`)
    .bind(b.status ?? null, b.homeScore ?? null, b.awayScore ?? null, b.streamUrl !== undefined ? 1 : 0, b.streamUrl ?? null, now(), id)]
  // keep the live timeline: one event per changed side, so the running score always adds up
  for (const side of ['home', 'away'] as const) {
    const next = side === 'home' ? b.homeScore : b.awayScore, prev = Number(before[`${side}_score`])
    if (next !== undefined && next !== prev)
      stmts.push(db.prepare('INSERT INTO score_events (fixture_id, side, delta, label, by_user) VALUES (?, ?, ?, ?, ?)').bind(id, side, next - prev, b.label ?? 'Score update', u.id))
  }
  // once a match has gone live (or final) its picks stay locked, even if it is later set back to 'scheduled'
  const status = b.status ?? String(before.status)
  if (before.status === 'live' || before.status === 'final' || status === 'live' || status === 'final')
    stmts.push(db.prepare('UPDATE predictions SET locked_at = COALESCE(locked_at, ?) WHERE fixture_id = ?').bind(now(), id))
  await db.batch(stmts)
  // points follow the final result: scored when it turns final, re-scored when a final score is corrected (also
  // final → live → final), and taken back when the result is withdrawn (final → anything else)
  const scoreChanged = (b.homeScore !== undefined && b.homeScore !== Number(before.home_score)) || (b.awayScore !== undefined && b.awayScore !== Number(before.away_score))
  if (status === 'final' && (before.status !== 'final' || scoreChanged)) await scorePredictions(db, id)
  else if (before.status === 'final' && status !== 'final') await unscorePredictions(db, id)
  return c.json(toFixture((await db.prepare('SELECT * FROM fixtures WHERE id = ?').bind(id).first<Row>())!), 200)
})

app.openapi(createRoute({
  method: 'post', path: '/v1/admin/fixtures/{id}/events', tags: ['admin'], security: bearer,
  request: {
    params: z.object({ id: z.string() }),
    body: { content: { 'application/json': { schema: z.object({ side: z.enum(['home', 'away']), delta: z.number().int().min(-10).max(10).refine(d => d !== 0, 'delta must not be 0'), label: z.string().max(40).optional() }) } } },
  },
  responses: { 200: json(z.object({ fixture: Fixture, event: ScoreEvent }), 'Scored'), 404: json(Err, 'Not found'), 409: json(Err, 'not_live'), 422: json(Err, 'no_change (the score would not move)') },
}), async c => {
  const { id } = c.req.valid('param'), b = c.req.valid('json'), u = c.get('user'), db = c.env.DB
  const f = await db.prepare('SELECT status, home_score, away_score FROM fixtures WHERE id = ?').bind(id).first<{ status: string; home_score: number; away_score: number }>()
  if (!f) return c.json({ error: 'not_found' }, 404)
  if (f.status !== 'live') return c.json({ error: 'not_live' }, 409)
  const col = b.side === 'home' ? 'home_score' : 'away_score' // whitelisted by the enum
  // a correction that can't move the score (it never drops below 0) is a no-op: no event, no updated_at bump, no new ETag
  if (Math.max(0, Number(f[col]) + b.delta) === Number(f[col])) return c.json({ error: 'no_change' }, 422)
  // one transaction: the event records the effective delta, then the score moves; both guarded so a concurrent
  // correction that already took the score to 0 still writes nothing
  await db.batch([
    db.prepare(`INSERT INTO score_events (fixture_id, side, delta, label, by_user) SELECT id, ?, MAX(0, ${col} + ?) - ${col}, ?, ? FROM fixtures WHERE id = ? AND MAX(0, ${col} + ?) != ${col}`)
      .bind(b.side, b.delta, b.label ?? null, u.id, id, b.delta),
    db.prepare(`UPDATE fixtures SET ${col} = MAX(0, ${col} + ?), updated_at = ? WHERE id = ? AND MAX(0, ${col} + ?) != ${col}`).bind(b.delta, now(), id, b.delta),
  ])
  const [fx, ev] = await Promise.all([
    db.prepare('SELECT * FROM fixtures WHERE id = ?').bind(id).first<Row>(),
    db.prepare(`${EVENTS_SQL} ORDER BY id DESC LIMIT 1`).bind(id).first<Row>(),
  ])
  return c.json({ fixture: toFixture(fx!), event: toEvent(ev!) }, 200)
})

/** On the final whistle (and on any correction of a final score): lock every pick and award winner (+10) and margin
 *  (+15) from the current score. One batch: earlier winner/margin awards for this fixture are removed first, so a
 *  corrected result re-scores every pick exactly once and a repeat call changes nothing. */
async function scorePredictions(db: D1Database, fixtureId: string) {
  const f = (await db.prepare('SELECT home_score, away_score FROM fixtures WHERE id = ?').bind(fixtureId).first<{ home_score: number; away_score: number }>())!
  const diff = f.home_score - f.away_score
  const winner = diff > 0 ? 'home' : 'away', m = Math.abs(diff), margin = m >= 4 ? '4+' : String(m)
  const { results } = await db.prepare('SELECT user_id, winner, margin FROM predictions WHERE fixture_id = ?').bind(fixtureId).all<{ user_id: string; winner: string; margin: string | null }>()
  const at = now()
  const stmts: D1PreparedStatement[] = [db.prepare("DELETE FROM points_ledger WHERE ref = ? AND reason IN ('winner', 'margin')").bind(fixtureId)]
  if (diff !== 0) { // a draw: nobody's winner pick is right (the picks are still locked and marked scored)
    for (const p of results) {
      if (p.winner === winner) stmts.push(db.prepare("INSERT OR IGNORE INTO points_ledger (user_id, delta, reason, ref, at) VALUES (?, 10, 'winner', ?, ?)").bind(p.user_id, fixtureId, at))
      if (p.winner === winner && p.margin === margin) stmts.push(db.prepare("INSERT OR IGNORE INTO points_ledger (user_id, delta, reason, ref, at) VALUES (?, 15, 'margin', ?, ?)").bind(p.user_id, fixtureId, at))
    }
  }
  stmts.push(db.prepare('UPDATE predictions SET scored = 1, locked_at = COALESCE(locked_at, ?) WHERE fixture_id = ?').bind(at, fixtureId))
  await db.batch(stmts)
}

/** A result withdrawn (final → live / scheduled / cancelled): its awards go, the picks stay locked and pending again. */
async function unscorePredictions(db: D1Database, fixtureId: string) {
  await db.batch([
    db.prepare("DELETE FROM points_ledger WHERE ref = ? AND reason IN ('winner', 'margin')").bind(fixtureId),
    db.prepare('UPDATE predictions SET scored = 0 WHERE fixture_id = ?').bind(fixtureId),
  ])
}

// ---------------------------------------------------------------- contract
app.doc31('/v1/openapi.json', c => ({ openapi: '3.1.0', info: { title: 'URJA 2027 API', version: '1.1.0' }, servers: [{ url: new URL(c.req.url).origin }] }))

export default app
