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
const TeamRef = z.object({ id: z.string(), name: z.string(), college: z.string() }).openapi('TeamRef')
const Fixture = z.object({
  id: z.string(), sportId: z.string(), stage: z.string(), home: z.string().nullable(), away: z.string().nullable(), venue: z.string(),
  startsAt: z.string(), status: z.enum(['scheduled', 'live', 'final', 'cancelled']), homeScore: z.number().int(), awayScore: z.number().int(),
  streamUrl: z.string().nullable(), predictable: z.boolean(), updatedAt: z.string(),
  homeTeam: TeamRef.nullable().openapi({ description: 'The college team on the home side, when the fixture is linked to one' }),
  awayTeam: TeamRef.nullable(),
}).openapi('Fixture')
const Team = z.object({ id: z.string(), sportId: z.string(), name: z.string(), college: z.string(), status: z.enum(['active', 'withdrawn']), source: z.enum(['registration', 'organiser']) }).openapi('Team')
const Standing = z.object({ rank: z.number().int(), college: z.string(), teams: z.number().int(), played: z.number().int(), won: z.number().int(), drawn: z.number().int(), lost: z.number().int(), points: z.number().int() }).openapi('Standing')
const Standings = z.object({ updatedAt: z.string(), sportId: z.string().nullable(), rules: z.object({ win: z.number().int(), draw: z.number().int(), loss: z.number().int() }), entries: z.array(Standing) }).openapi('Standings')
const CollegeEntry = z.object({ rank: z.number().int(), college: z.string(), fans: z.number().int(), points: z.number().int(), isMine: z.boolean() }).openapi('CollegeEntry')
const CollegeBoard = z.object({ updatedAt: z.string(), entries: z.array(CollegeEntry), myCollege: z.string().nullable() }).openapi('CollegeBoard')
const ShopItem = z.object({
  id: z.string(), name: z.string(), blurb: z.string().nullable(), icon: z.string(), cost: z.number().int().openapi({ description: 'In points; 0 for a stamp-card goodie' }),
  needsStamps: z.number().int(), stockLeft: z.number().int(), sample: z.boolean(), mine: z.enum(['reserved', 'collected']).nullable(),
}).openapi('ShopItem')
const Shop = z.object({ balance: z.number().int().nullable(), stamps: z.number().int().nullable(), items: z.array(ShopItem) }).openapi('Shop')
const User = z.object({ id: z.string(), email: z.string(), name: z.string(), avatarUrl: z.string().nullable(), college: z.string().nullable(), isThapar: z.boolean(), role: z.enum(['fan', 'volunteer', 'organiser', 'admin']) }).openapi('User')
const Session = z.object({ token: z.string(), user: User }).openapi('Session')
const Registration = z.object({ id: z.string(), sportId: z.string(), teamName: z.string().nullable(), college: z.string().nullable(), members: z.array(z.object({ name: z.string(), email: z.string().optional() })), status: z.string(), createdAt: z.string() }).openapi('Registration')
const Margin = z.enum(['1', '2', '3', '4+'])
const Prediction = z.object({
  fixtureId: z.string(), winner: z.enum(['home', 'away']), margin: Margin.nullable(), locked: z.boolean(),
  outcome: z.enum(['pending', 'won', 'lost']), earned: z.object({ winner: z.number().int(), margin: z.number().int() }),
  scoredAt: z.string().nullable(), updatedAt: z.string(),
}).openapi('Prediction')
const Me = z.object({ user: User, points: z.number().int().openapi({ description: 'Spendable balance (earned minus redeemed)' }), pointsEarned: z.number().int(), stamps: z.array(z.enum(ERAS)), registrations: z.array(Registration), predictions: z.array(Prediction) }).openapi('Me')
const LiveFixture = z.object({ id: z.string(), status: z.enum(['scheduled', 'live', 'final']), homeScore: z.number().int(), awayScore: z.number().int(), lastEventId: z.number().int().nullable(), updatedAt: z.string() }).openapi('LiveFixture')
const Live = z.object({ serverNow: z.string(), liveCount: z.number().int(), fixtures: z.array(LiveFixture) }).openapi('Live')
const ScoreEvent = z.object({ id: z.number().int(), side: z.enum(['home', 'away']).nullable(), delta: z.number().int(), label: z.string().nullable(), at: z.string(), homeScore: z.number().int(), awayScore: z.number().int() }).openapi('ScoreEvent')
const Pass = z.object({ token: z.string(), expiresAt: z.string(), serverNow: z.string(), stamps: z.array(z.object({ era: z.enum(ERAS), at: z.string() })) }).openapi('Pass')
const PointsEntry = z.object({ id: z.number().int(), delta: z.number().int(), reason: z.enum(['winner', 'margin', 'checkin', 'stamp', 'redeem', 'adjustment']), ref: z.string().nullable(), refLabel: z.string().nullable(), at: z.string() }).openapi('PointsEntry')
const Points = z.object({ total: z.number().int().openapi({ description: 'The balance' }), earned: z.number().int(), spent: z.number().int(), entries: z.array(PointsEntry) }).openapi('Points')
const LeaderEntry = z.object({ rank: z.number().int(), displayName: z.string(), college: z.string().nullable(), points: z.number().int(), isMe: z.boolean() }).openapi('LeaderEntry')
const Leaderboard = z.object({
  updatedAt: z.string().openapi({ description: 'When this ranking was computed (the response time)' }),
  lastAwardAt: z.string().nullable().openapi({ description: 'When points were last awarded to anyone' }),
  total: z.number().int(), entries: z.array(LeaderEntry), me: z.object({ rank: z.number().int().nullable(), points: z.number().int() }).nullable() }).openapi('Leaderboard')
const bearer = [{ bearer: [] }]
app.openAPIRegistry.registerComponent('securitySchemes', 'bearer', { type: 'http', scheme: 'bearer' })
const json = <T extends z.ZodTypeAny>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } })

type Row = Record<string, unknown>
/** Fixtures with their teams: always read through FX (the joined teams feed homeTeam / awayTeam). */
const FX = `SELECT f.*, ht.name AS ht_name, ht.college AS ht_college, awt.name AS at_name, awt.college AS at_college FROM fixtures f
  LEFT JOIN teams ht ON ht.id = f.home_team_id LEFT JOIN teams awt ON awt.id = f.away_team_id`
const toFixture = (r: Row) => ({ id: r.id, sportId: r.sport_id, stage: r.stage, home: r.ht_name ?? r.home, away: r.at_name ?? r.away, venue: r.venue, startsAt: r.starts_at,
  status: r.status, homeScore: r.home_score, awayScore: r.away_score, streamUrl: r.stream_url ?? null, predictable: !!r.predictable, updatedAt: r.updated_at,
  homeTeam: r.home_team_id && r.ht_name ? { id: String(r.home_team_id), name: String(r.ht_name), college: String(r.ht_college) } : null,
  awayTeam: r.away_team_id && r.at_name ? { id: String(r.away_team_id), name: String(r.at_name), college: String(r.at_college) } : null }) as z.infer<typeof Fixture>
const toTeam = (r: Row) => ({ id: String(r.id), sportId: String(r.sport_id), name: String(r.name), college: String(r.college), status: r.status as 'active' | 'withdrawn', source: (r.registration_id ? 'registration' : 'organiser') as 'registration' | 'organiser' })
const toUser = (r: Row) => ({ id: r.id, email: r.email, name: r.name, avatarUrl: r.avatar_url ?? null, college: r.college ?? null, isThapar: !!r.is_thapar, role: r.role }) as z.infer<typeof User>
const toReg = (r: Row) => ({ id: r.id, sportId: r.sport_id, teamName: r.team_name ?? null, college: (r.college ?? null) as string | null, members: JSON.parse(String(r.members ?? '[]')), status: r.status, createdAt: r.created_at }) as z.infer<typeof Registration>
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
  const q = status ? c.env.DB.prepare(`${FX} WHERE f.status = ? ORDER BY f.starts_at, f.id`).bind(status)
    : include === 'cancelled' ? c.env.DB.prepare(`${FX} ORDER BY f.starts_at, f.id`)
    : c.env.DB.prepare(`${FX} WHERE f.status != 'cancelled' ORDER BY f.starts_at, f.id`)
  const { results } = await q.all<Row>()
  return c.json(results.map(toFixture), 200)
})

app.openapi(createRoute({
  method: 'get', path: '/v1/fixtures/{id}', tags: ['public'], request: { params: z.object({ id: z.string() }) },
  responses: { 200: json(Fixture, 'One fixture'), 404: json(Err, 'Not found') },
}), async c => {
  const r = await c.env.DB.prepare(`${FX} WHERE f.id = ?`).bind(c.req.valid('param').id).first<Row>()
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
  const f = await db.prepare(`${FX} WHERE f.id = ?`).bind(id).first<Row>()
  if (!f) return c.json({ error: 'not_found' }, 404)
  const { results } = await db.prepare(`${EVENTS_SQL} WHERE id > ? ORDER BY id DESC LIMIT ?`).bind(id, after ?? 0, limit).all<Row>()
  return c.json({ fixture: toFixture(f), events: results.map(toEvent) }, 200)
})

app.openapi(createRoute({
  method: 'get', path: '/v1/leaderboard', tags: ['public'],
  request: { query: z.object({ limit: z.coerce.number().int().min(1).max(100).default(50), college: z.string().max(120).optional().openapi({ description: 'Only fans of this college (ranks are within it)' }) }) },
  responses: { 200: json(Leaderboard, 'Ranked by points earned (redeeming in the shop never costs a place); display names only, never emails') },
}), async c => {
  const { limit, college } = c.req.valid('query'), db = c.env.DB
  const viewer = await optionalUser(c)
  // ?1 = the college filter (null = everyone)
  const RANKED = `WITH t AS (SELECT l.user_id, SUM(CASE WHEN l.reason = 'redeem' THEN 0 ELSE l.delta END) AS points, MAX(l.at) AS last_at
      FROM points_ledger l JOIN users u ON u.id = l.user_id WHERE ?1 IS NULL OR u.college = ?1 GROUP BY l.user_id HAVING points > 0),
    r AS (SELECT t.user_id, t.points, t.last_at, RANK() OVER (ORDER BY t.points DESC, t.last_at ASC) AS rank FROM t)`
  const cf = college ?? null
  const [top, total, updated, mine] = await Promise.all([
    db.prepare(`${RANKED} SELECT r.rank, r.points, r.user_id, u.name, u.college FROM r JOIN users u ON u.id = r.user_id ORDER BY r.rank, u.name LIMIT ?2`).bind(cf, limit).all<Row>(),
    db.prepare(`${RANKED} SELECT COUNT(*) AS n FROM r`).bind(cf).first<{ n: number }>(),
    db.prepare('SELECT MAX(at) AS at FROM points_ledger').first<{ at: string | null }>(),
    viewer ? db.prepare(`SELECT (SELECT COALESCE(SUM(CASE WHEN reason = 'redeem' THEN 0 ELSE delta END), 0) FROM points_ledger WHERE user_id = ?2) AS points,
      (${RANKED} SELECT rank FROM r WHERE user_id = ?2) AS rank`).bind(cf, viewer.id).first<{ points: number; rank: number | null }>() : Promise.resolve(null),
  ])
  c.header('Cache-Control', viewer ? 'private, no-cache' : 'public, max-age=30')
  return c.json({
    updatedAt: now(), lastAwardAt: updated?.at ?? null, total: total?.n ?? 0,
    entries: top.results.map(r => ({ rank: Number(r.rank), displayName: displayName(String(r.name)), college: (r.college ?? null) as string | null, points: Number(r.points), isMe: !!viewer && r.user_id === viewer.id })),
    me: viewer ? { rank: mine?.rank == null ? null : Number(mine.rank), points: Number(mine?.points ?? 0) } : null,
  }, 200)
})

app.openapi(createRoute({
  method: 'get', path: '/v1/leaderboard/colleges', tags: ['public'],
  request: { query: z.object({ limit: z.coerce.number().int().min(1).max(100).default(50) }) },
  responses: { 200: json(CollegeBoard, "Colleges ranked by the points their fans have earned (predictions and check-ins)") },
}), async c => {
  const { limit } = c.req.valid('query'), db = c.env.DB
  const viewer = await optionalUser(c)
  const [rows, me] = await Promise.all([
    db.prepare(`WITH t AS (SELECT user_id, SUM(CASE WHEN reason = 'redeem' THEN 0 ELSE delta END) AS p FROM points_ledger GROUP BY user_id HAVING p > 0)
      SELECT u.college, COUNT(*) AS fans, SUM(t.p) AS points, RANK() OVER (ORDER BY SUM(t.p) DESC) AS rank
      FROM t JOIN users u ON u.id = t.user_id WHERE u.college IS NOT NULL GROUP BY u.college ORDER BY rank, u.college LIMIT ?`).bind(limit).all<Row>(),
    viewer ? db.prepare('SELECT college FROM users WHERE id = ?').bind(viewer.id).first<{ college: string | null }>() : Promise.resolve(null),
  ])
  const mine = me?.college ?? null
  c.header('Cache-Control', viewer ? 'private, no-cache' : 'public, max-age=30')
  return c.json({ updatedAt: now(), myCollege: mine, entries: rows.results.map(r => ({ rank: Number(r.rank), college: String(r.college), fans: Number(r.fans), points: Number(r.points), isMine: mine != null && r.college === mine })) }, 200)
})

app.openapi(createRoute({
  method: 'get', path: '/v1/teams', tags: ['public'],
  request: { query: z.object({ sport: z.string().optional(), college: z.string().max(120).optional() }) },
  responses: { 200: json(z.array(Team), 'Active college teams (confirmed team registrations and organiser-added teams), by sport then college') },
}), async c => {
  const { sport, college } = c.req.valid('query')
  const { results } = await c.env.DB.prepare(`SELECT t.* FROM teams t JOIN sports s ON s.id = t.sport_id WHERE t.status = 'active'
    AND (?1 IS NULL OR t.sport_id = ?1) AND (?2 IS NULL OR t.college = ?2) ORDER BY s.sort, t.college, t.name`).bind(sport ?? null, college ?? null).all<Row>()
  c.header('Cache-Control', 'public, max-age=30')
  return c.json(results.map(toTeam), 200)
})

// College standings from final results between college teams: 3 for a win, 1 for a draw, 0 for a loss.
const STANDING_RULES = { win: 3, draw: 1, loss: 0 }
app.openapi(createRoute({
  method: 'get', path: '/v1/standings', tags: ['public'],
  request: { query: z.object({ sport: z.string().optional().openapi({ description: 'One sport; all sports when omitted' }) }) },
  responses: { 200: json(Standings, 'Colleges ranked by points from final results (win 3, draw 1), then wins; colleges with teams but no results yet are listed with zeros') },
}), async c => {
  const sport = c.req.valid('query').sport ?? null
  const side = (us: string, them: string, team: string) => `SELECT ${team}.college AS college,
      CASE WHEN f.${us}_score > f.${them}_score THEN 'w' WHEN f.${us}_score < f.${them}_score THEN 'l' ELSE 'd' END AS r
    FROM fixtures f JOIN teams ${team} ON ${team}.id = f.${us}_team_id
    WHERE f.status = 'final' AND f.home_team_id IS NOT NULL AND f.away_team_id IS NOT NULL AND (?1 IS NULL OR f.sport_id = ?1)`
  const { results } = await c.env.DB.prepare(`WITH res AS (${side('home', 'away', 'ht')} UNION ALL ${side('away', 'home', 'awt')}),
    agg AS (SELECT college, COUNT(*) AS played, SUM(r = 'w') AS won, SUM(r = 'd') AS drawn, SUM(r = 'l') AS lost,
      SUM(CASE r WHEN 'w' THEN ${STANDING_RULES.win} WHEN 'd' THEN ${STANDING_RULES.draw} ELSE ${STANDING_RULES.loss} END) AS points FROM res GROUP BY college),
    cols AS (SELECT college FROM teams WHERE status = 'active' AND (?1 IS NULL OR sport_id = ?1) UNION SELECT college FROM agg),
    t AS (SELECT cols.college, COALESCE(agg.played, 0) AS played, COALESCE(agg.won, 0) AS won, COALESCE(agg.drawn, 0) AS drawn,
      COALESCE(agg.lost, 0) AS lost, COALESCE(agg.points, 0) AS points,
      (SELECT COUNT(*) FROM teams x WHERE x.college = cols.college AND x.status = 'active' AND (?1 IS NULL OR x.sport_id = ?1)) AS teams
      FROM cols LEFT JOIN agg ON agg.college = cols.college)
    SELECT t.*, RANK() OVER (ORDER BY t.points DESC, t.won DESC, t.played ASC) AS rank FROM t ORDER BY rank, t.college`).bind(sport).all<Row>()
  c.header('Cache-Control', 'public, max-age=30')
  return c.json({ updatedAt: now(), sportId: sport, rules: STANDING_RULES, entries: results.map(r => ({ rank: Number(r.rank), college: String(r.college),
    teams: Number(r.teams), played: Number(r.played), won: Number(r.won), drawn: Number(r.drawn), lost: Number(r.lost), points: Number(r.points) })) }, 200)
})

// The merch shop: points only. Signed out it is a catalogue; signed in it adds the balance, the stamp count and what
// is already mine (reserved in the app, collected at the merch desk).
const SHOP_SQL = `SELECT g.*, g.stock - (SELECT COUNT(*) FROM redemptions r WHERE r.goodie_id = g.id) AS stock_left,
    (SELECT r.status FROM redemptions r WHERE r.goodie_id = g.id AND r.user_id = ?1) AS mine
  FROM goodies g WHERE g.active = 1`
const toShopItem = (r: Row) => ({ id: String(r.id), name: String(r.name), blurb: (r.blurb ?? null) as string | null, icon: String(r.icon ?? 'gift'), cost: Number(r.cost),
  needsStamps: Number(r.needs_stamps), stockLeft: Math.max(0, Number(r.stock_left)), sample: !!r.sample, mine: (r.mine ?? null) as 'reserved' | 'collected' | null })
async function balanceOf(db: D1Database, userId: string) {
  const r = await db.prepare('SELECT (SELECT COALESCE(SUM(delta), 0) FROM points_ledger WHERE user_id = ?1) AS b, (SELECT COUNT(*) FROM stamps WHERE user_id = ?1) AS s').bind(userId).first<{ b: number; s: number }>()
  return { balance: Number(r?.b ?? 0), stamps: Number(r?.s ?? 0) }
}
app.openapi(createRoute({
  method: 'get', path: '/v1/shop', tags: ['public'],
  responses: { 200: json(Shop, 'The merch shop: items, what each costs in points and how many are left') },
}), async c => {
  const viewer = await optionalUser(c), db = c.env.DB
  const [{ results }, mine] = await Promise.all([
    db.prepare(`${SHOP_SQL} ORDER BY g.sort, g.cost, g.name`).bind(viewer?.id ?? null).all<Row>(),
    viewer ? balanceOf(db, viewer.id) : Promise.resolve(null),
  ])
  c.header('Cache-Control', viewer ? 'private, no-cache' : 'public, max-age=30')
  return c.json({ balance: mine?.balance ?? null, stamps: mine?.stamps ?? null, items: results.map(toShopItem) }, 200)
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

app.post('/v1/auth/preview', async c => {
  if (c.env.ENVIRONMENT !== 'preview') return c.json({ error: 'not_found' }, 404)
  const guest = uuid()
  const user = toUser(await upsertUser(c, { sub: `preview:${guest}`, email: `${guest}@example.invalid`, name: 'Preview Fan' }))
  const token = await signSession({ id: user.id, email: user.email, name: user.name, role: 'fan' }, c.env.SESSION_SECRET)
  return c.json({ token, user })
})

// ---------------------------------------------------------------- signed in
app.use('/v1/me/*', requireUser()); app.use('/v1/me', requireUser())
app.use('/v1/registrations', requireUser()); app.use('/v1/registrations/*', requireUser()); app.use('/v1/predictions/*', requireUser())

app.openapi(createRoute({ method: 'get', path: '/v1/me', tags: ['me'], security: bearer, responses: { 200: json(Me, 'Me') } }), async c => {
  const u = c.get('user'), db = c.env.DB
  const [row, pts, st, regs, preds] = await Promise.all([
    db.prepare('SELECT * FROM users WHERE id = ?').bind(u.id).first<Row>(),
    db.prepare("SELECT COALESCE(SUM(delta), 0) AS p, COALESCE(SUM(CASE WHEN reason = 'redeem' THEN 0 ELSE delta END), 0) AS e FROM points_ledger WHERE user_id = ?").bind(u.id).first<{ p: number; e: number }>(),
    db.prepare('SELECT era FROM stamps WHERE user_id = ? ORDER BY at').bind(u.id).all<{ era: Era }>(),
    db.prepare('SELECT * FROM registrations WHERE user_id = ? ORDER BY created_at').bind(u.id).all<Row>(),
    db.prepare(`${PRED_SELECT} WHERE p.user_id = ? ORDER BY f.starts_at`).bind(now(), u.id).all<Row>(),
  ])
  return c.json({
    user: toUser(row!), points: pts?.p ?? 0, pointsEarned: pts?.e ?? 0, stamps: st.results.map(s => s.era), registrations: regs.results.map(toReg),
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
  const { results } = await db.prepare(`SELECT l.id, l.delta, l.reason, l.ref, l.at, COALESCE(ht.name, f.home) AS home, COALESCE(awt.name, f.away) AS away, f.stage, g.name AS goodie
    FROM points_ledger l LEFT JOIN fixtures f ON f.id = l.ref LEFT JOIN teams ht ON ht.id = f.home_team_id LEFT JOIN teams awt ON awt.id = f.away_team_id
    LEFT JOIN goodies g ON l.reason = 'redeem' AND g.id = l.ref WHERE l.user_id = ? ORDER BY l.at DESC, l.id DESC`).bind(u.id).all<Row>()
  const label = (r: Row): string | null => {
    const ref = r.ref == null ? null : String(r.ref)
    if (ref?.startsWith('stamp:')) return `${ref.slice(6).toUpperCase()} stamp`
    if (r.goodie) return String(r.goodie)
    if (r.home && r.away) return `${r.home} vs ${r.away}`
    return r.stage ? String(r.stage) : null
  }
  const entries = results.map(r => ({ id: Number(r.id), delta: Number(r.delta), reason: r.reason as z.infer<typeof PointsEntry>['reason'], ref: (r.ref ?? null) as string | null, refLabel: label(r), at: String(r.at) }))
  const spent = -entries.filter(e => e.reason === 'redeem').reduce((s, e) => s + e.delta, 0)
  const total = entries.reduce((s, e) => s + e.delta, 0)
  return c.json({ total, earned: total + spent, spent, entries }, 200)
})

app.openapi(createRoute({
  method: 'post', path: '/v1/registrations', tags: ['me'], security: bearer,
  request: { body: { content: { 'application/json': { schema: z.object({ sportId: z.string(), teamName: z.string().max(60).optional(), college: z.string().max(120).optional().openapi({ description: 'The college the entry represents (defaults to the account\'s college)' }), members: z.array(z.object({ name: z.string().max(80), email: z.string().email().optional() })).max(20).default([]) }) } } } },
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
  const college = b.college?.trim() || null
  // re-registering after a withdrawal starts again as "interested"; the account remembers its college the first time
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO registrations (id, user_id, sport_id, team_name, members, college) VALUES (?, ?, ?, ?, ?, COALESCE(?, (SELECT college FROM users WHERE id = ?)))
      ON CONFLICT(user_id, sport_id) DO UPDATE SET team_name = excluded.team_name, members = excluded.members, college = excluded.college,
        status = CASE WHEN registrations.status = 'withdrawn' THEN 'interested' ELSE registrations.status END`)
      .bind(uuid(), u.id, b.sportId, teamName, JSON.stringify(members), college, u.id),
    c.env.DB.prepare('UPDATE users SET college = ? WHERE id = ? AND college IS NULL AND ? IS NOT NULL').bind(college, u.id, college),
  ])
  const r = await c.env.DB.prepare('SELECT * FROM registrations WHERE user_id = ? AND sport_id = ?').bind(u.id, b.sportId).first<Row>()
  await syncTeam(c.env.DB, String(r!.id))
  return c.json(toReg(r!), 201)
})

app.openapi(createRoute({
  method: 'delete', path: '/v1/registrations/{id}', tags: ['me'], security: bearer, request: { params: z.object({ id: z.string() }) },
  responses: { 200: json(Registration, 'Withdrawn'), 404: json(Err, 'Not yours or unknown') },
}), async c => {
  const u = c.get('user'), { id } = c.req.valid('param'), db = c.env.DB
  const res = await db.prepare("UPDATE registrations SET status = 'withdrawn' WHERE id = ? AND user_id = ?").bind(id, u.id).run()
  if (!res.meta.changes) return c.json({ error: 'not_found' }, 404)
  await syncTeam(db, id)
  return c.json(toReg((await db.prepare('SELECT * FROM registrations WHERE id = ?').bind(id).first<Row>())!), 200)
})

const ShopParams = z.object({ id: z.string() })
app.openapi(createRoute({
  method: 'post', path: '/v1/me/shop/{id}/redeem', tags: ['me'], security: bearer, request: { params: ShopParams },
  responses: {
    200: json(z.object({ item: ShopItem, balance: z.number().int() }), 'Reserved: collect it at the merch desk with your pass'),
    404: json(Err, 'Unknown item'),
    409: json(Err, 'already_redeemed, out_of_stock, not_enough_points or needs_stamps'),
  },
}), async c => {
  const u = c.get('user'), { id } = c.req.valid('param'), db = c.env.DB
  // one transaction: the reservation is written only if every rule still holds at that instant (stock, balance, stamps,
  // one of each per person), and the points come off only for the reservation that was written
  const [ins] = await db.batch([
    db.prepare(`INSERT INTO redemptions (user_id, goodie_id, status) SELECT ?1, g.id, 'reserved' FROM goodies g WHERE g.id = ?2 AND g.active = 1
      AND (SELECT COUNT(*) FROM redemptions r WHERE r.goodie_id = g.id) < g.stock
      AND (SELECT COALESCE(SUM(delta), 0) FROM points_ledger WHERE user_id = ?1) >= g.cost
      AND (SELECT COUNT(*) FROM stamps WHERE user_id = ?1) >= g.needs_stamps
      AND NOT EXISTS (SELECT 1 FROM redemptions r WHERE r.user_id = ?1 AND r.goodie_id = g.id)`).bind(u.id, id),
    db.prepare(`INSERT OR IGNORE INTO points_ledger (user_id, delta, reason, ref) SELECT r.user_id, -g.cost, 'redeem', g.id
      FROM redemptions r JOIN goodies g ON g.id = r.goodie_id WHERE r.user_id = ?1 AND r.goodie_id = ?2 AND r.status = 'reserved' AND g.cost > 0`).bind(u.id, id),
  ])
  const item = await db.prepare(`${SHOP_SQL} AND g.id = ?2`).bind(u.id, id).first<Row>()
  if (!item) return c.json({ error: 'not_found' }, 404)
  const { balance, stamps } = await balanceOf(db, u.id)
  if (!(ins.meta.changes ?? 0)) {
    const why = item.mine ? 'already_redeemed' : Number(item.stock_left) <= 0 ? 'out_of_stock' : stamps < Number(item.needs_stamps) ? 'needs_stamps' : 'not_enough_points'
    return c.json({ error: why }, 409)
  }
  return c.json({ item: toShopItem(item), balance }, 200)
})

app.openapi(createRoute({
  method: 'post', path: '/v1/me/shop/{id}/cancel', tags: ['me'], security: bearer, request: { params: ShopParams },
  responses: { 200: json(z.object({ item: ShopItem, balance: z.number().int() }), 'Reservation cancelled, points back'), 404: json(Err, 'No reservation (or already collected)') },
}), async c => {
  const u = c.get('user'), { id } = c.req.valid('param'), db = c.env.DB
  const [del] = await db.batch([
    db.prepare("DELETE FROM redemptions WHERE user_id = ? AND goodie_id = ? AND status = 'reserved'").bind(u.id, id),
    db.prepare("DELETE FROM points_ledger WHERE user_id = ? AND reason = 'redeem' AND ref = ? AND NOT EXISTS (SELECT 1 FROM redemptions WHERE user_id = ? AND goodie_id = ?)").bind(u.id, id, u.id, id),
  ])
  if (!(del.meta.changes ?? 0)) return c.json({ error: 'not_found' }, 404)
  const item = await db.prepare(`${SHOP_SQL} AND g.id = ?2`).bind(u.id, id).first<Row>()
  return c.json({ item: toShopItem(item!), balance: (await balanceOf(db, u.id)).balance }, 200)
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
  const claim = await checkPass(c.env, b.token)
  if (claim === 'invalid') return c.json({ error: 'invalid_pass' }, 400)
  if (claim === 'expired') return c.json({ error: 'pass_expired' }, 410)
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

/** A scanned pass (QR content "urja:pass:v1:<token>"): its holder, or why it can't be used (30 s grace on expiry). */
async function checkPass(env: AppEnv['Bindings'], raw: string): Promise<{ userId: string } | 'invalid' | 'expired'> {
  const claim = await passVerify(raw.replace(/^urja:pass:v1:/, ''), async userId => {
    const r = await env.DB.prepare('SELECT pass_secret FROM users WHERE id = ?').bind(userId).first<{ pass_secret: string }>()
    return r ? `${env.SESSION_SECRET}:${r.pass_secret}` : null
  })
  if (!claim) return 'invalid'
  if (claim.exp + 30 < Date.now() / 1000) return 'expired'
  return { userId: claim.userId }
}

// The merch desk: scan the pass to see what the holder reserved; send goodieId to hand that item over.
app.openapi(createRoute({
  method: 'post', path: '/v1/volunteer/handover', tags: ['volunteer'], security: bearer,
  request: { body: { content: { 'application/json': { schema: z.object({ token: z.string().min(3).max(400), goodieId: z.string().optional() }) } } } },
  responses: {
    200: json(z.object({ handedOver: z.boolean(), holder: z.object({ displayName: z.string() }), items: z.array(z.object({ id: z.string(), name: z.string(), status: z.enum(['reserved', 'collected']) })) }), "The holder's redemptions (handedOver=true when goodieId was reserved and is now collected)"),
    400: json(Err, 'invalid_pass'), 410: json(Err, 'pass_expired'),
  },
}), async c => {
  const v = c.get('user'), b = c.req.valid('json'), db = c.env.DB
  const claim = await checkPass(c.env, b.token)
  if (claim === 'invalid') return c.json({ error: 'invalid_pass' }, 400)
  if (claim === 'expired') return c.json({ error: 'pass_expired' }, 410)
  let handed = false
  if (b.goodieId) {
    const r = await db.prepare("UPDATE redemptions SET status = 'collected', collected_at = ?, by_user = ? WHERE user_id = ? AND goodie_id = ? AND status = 'reserved'")
      .bind(now(), v.id, claim.userId, b.goodieId).run()
    handed = (r.meta.changes ?? 0) > 0
  }
  const [holder, items] = await Promise.all([
    db.prepare('SELECT name FROM users WHERE id = ?').bind(claim.userId).first<{ name: string }>(),
    db.prepare('SELECT g.id, g.name, r.status FROM redemptions r JOIN goodies g ON g.id = r.goodie_id WHERE r.user_id = ? ORDER BY r.at').bind(claim.userId).all<Row>(),
  ])
  return c.json({ handedOver: handed, holder: { displayName: displayName(holder?.name ?? '') }, items: items.results.map(r => ({ id: String(r.id), name: String(r.name), status: r.status as 'reserved' | 'collected' })) }, 200)
})

// ---------------------------------------------------------------- organisers
app.use('/v1/admin/*', requireUser('organiser'))
/** A team that may play in a fixture of `sportId`: same sport, not withdrawn. */
async function teamFits(db: D1Database, teamId: string, sportId: string) {
  return !!(await db.prepare("SELECT 1 FROM teams WHERE id = ? AND sport_id = ? AND status = 'active'").bind(teamId, sportId).first())
}

/** Keeps a team registration's team in step with it: confirmed → an active team (named and placed by the entry, the
 *  college falling back to the captain's); anything else → the team is withdrawn (kept, so past fixtures still name it). */
async function syncTeam(db: D1Database, registrationId: string) {
  const r = await db.prepare('SELECT r.*, u.college AS u_college FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.id = ?').bind(registrationId).first<Row>()
  if (!r) return
  const college = (r.college ?? r.u_college ?? null) as string | null
  if (r.status === 'confirmed' && r.team_name && college) {
    await db.prepare(`INSERT INTO teams (id, sport_id, name, college, registration_id) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(registration_id) DO UPDATE SET name = excluded.name, college = excluded.college, sport_id = excluded.sport_id, status = 'active'`)
      .bind(uuid(), r.sport_id, r.team_name, college, registrationId).run()
  } else {
    await db.prepare("UPDATE teams SET status = 'withdrawn' WHERE registration_id = ?").bind(registrationId).run()
  }
}

app.openapi(createRoute({
  method: 'get', path: '/v1/admin/registrations', tags: ['admin'], security: bearer,
  request: { query: z.object({ sport: z.string().optional(), status: z.enum(['interested', 'pending_payment', 'confirmed', 'withdrawn']).optional() }) },
  responses: { 200: json(z.array(Registration.extend({ captain: z.object({ name: z.string(), email: z.string() }) })), 'Registrations, newest first') },
}), async c => {
  const { sport, status } = c.req.valid('query')
  const { results } = await c.env.DB.prepare(`SELECT r.*, u.name AS u_name, u.email AS u_email, COALESCE(r.college, u.college) AS college FROM registrations r JOIN users u ON u.id = r.user_id
    WHERE (?1 IS NULL OR r.sport_id = ?1) AND (?2 IS NULL OR r.status = ?2) ORDER BY r.created_at DESC`).bind(sport ?? null, status ?? null).all<Row>()
  return c.json(results.map(r => ({ ...toReg(r), captain: { name: String(r.u_name), email: String(r.u_email) } })), 200)
})

app.openapi(createRoute({
  method: 'patch', path: '/v1/admin/registrations/{id}', tags: ['admin'], security: bearer,
  request: { params: z.object({ id: z.string() }), body: { content: { 'application/json': { schema: z.object({ status: z.enum(['interested', 'pending_payment', 'confirmed', 'withdrawn']).optional(), college: z.string().min(2).max(120).optional() }) } } } },
  responses: { 200: json(z.object({ registration: Registration, team: Team.nullable() }), 'Updated; a confirmed team entry is now a team'), 404: json(Err, 'Not found'), 422: json(Err, 'college_required (a team needs a college before it can be confirmed)') },
}), async c => {
  const { id } = c.req.valid('param'), b = c.req.valid('json'), db = c.env.DB
  const r = await db.prepare('SELECT r.*, u.college AS u_college FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.id = ?').bind(id).first<Row>()
  if (!r) return c.json({ error: 'not_found' }, 404)
  if (b.status === 'confirmed' && r.team_name && !(b.college ?? r.college ?? r.u_college)) return c.json({ error: 'college_required' }, 422)
  await db.prepare('UPDATE registrations SET status = COALESCE(?, status), college = COALESCE(?, college) WHERE id = ?').bind(b.status ?? null, b.college?.trim() ?? null, id).run()
  await syncTeam(db, id)
  const [reg, team] = await Promise.all([
    db.prepare('SELECT * FROM registrations WHERE id = ?').bind(id).first<Row>(),
    db.prepare('SELECT * FROM teams WHERE registration_id = ?').bind(id).first<Row>(),
  ])
  return c.json({ registration: toReg(reg!), team: team ? toTeam(team) : null }, 200)
})

app.openapi(createRoute({
  method: 'post', path: '/v1/admin/teams', tags: ['admin'], security: bearer,
  request: { body: { content: { 'application/json': { schema: z.object({ sportId: z.string(), name: z.string().min(1).max(60), college: z.string().min(2).max(120) }) } } } },
  responses: { 201: json(Team, 'Added'), 404: json(Err, 'Unknown sport') },
}), async c => {
  const b = c.req.valid('json'), db = c.env.DB
  if (!(await db.prepare('SELECT 1 FROM sports WHERE id = ?').bind(b.sportId).first())) return c.json({ error: 'unknown_sport' }, 404)
  const id = uuid()
  await db.prepare('INSERT INTO teams (id, sport_id, name, college) VALUES (?, ?, ?, ?)').bind(id, b.sportId, b.name.trim(), b.college.trim()).run()
  return c.json(toTeam((await db.prepare('SELECT * FROM teams WHERE id = ?').bind(id).first<Row>())!), 201)
})

app.openapi(createRoute({
  method: 'patch', path: '/v1/admin/teams/{id}', tags: ['admin'], security: bearer,
  request: { params: z.object({ id: z.string() }), body: { content: { 'application/json': { schema: z.object({ name: z.string().min(1).max(60).optional(), college: z.string().min(2).max(120).optional(), status: z.enum(['active', 'withdrawn']).optional() }) } } } },
  responses: { 200: json(Team, 'Updated'), 404: json(Err, 'Not found') },
}), async c => {
  const { id } = c.req.valid('param'), b = c.req.valid('json'), db = c.env.DB
  const res = await db.prepare('UPDATE teams SET name = COALESCE(?, name), college = COALESCE(?, college), status = COALESCE(?, status) WHERE id = ?')
    .bind(b.name?.trim() ?? null, b.college?.trim() ?? null, b.status ?? null, id).run()
  if (!res.meta.changes) return c.json({ error: 'not_found' }, 404)
  // the fixtures' plain-text names follow a rename
  if (b.name) await db.batch([
    db.prepare('UPDATE fixtures SET home = ?, updated_at = ? WHERE home_team_id = ?').bind(b.name.trim(), now(), id),
    db.prepare('UPDATE fixtures SET away = ?, updated_at = ? WHERE away_team_id = ?').bind(b.name.trim(), now(), id),
  ])
  return c.json(toTeam((await db.prepare('SELECT * FROM teams WHERE id = ?').bind(id).first<Row>())!), 200)
})

app.openapi(createRoute({
  method: 'post', path: '/v1/admin/fixtures', tags: ['admin'], security: bearer,
  request: { body: { content: { 'application/json': { schema: z.object({
    sportId: z.string(), stage: z.string().min(1).max(60), venue: z.string().min(1).max(80), startsAt: z.string().datetime(),
    homeTeamId: z.string().optional(), awayTeamId: z.string().optional(), home: z.string().max(60).optional(), away: z.string().max(60).optional(),
    predictable: z.boolean().default(false), streamUrl: z.string().url().optional(),
  }) } } } },
  responses: { 201: json(Fixture, 'Created'), 404: json(Err, 'Unknown sport'), 422: json(Err, 'team_mismatch') },
}), async c => {
  const b = c.req.valid('json'), db = c.env.DB
  if (!(await db.prepare('SELECT 1 FROM sports WHERE id = ?').bind(b.sportId).first())) return c.json({ error: 'unknown_sport' }, 404)
  for (const t of [b.homeTeamId, b.awayTeamId]) if (t && !(await teamFits(db, t, b.sportId))) return c.json({ error: 'team_mismatch' }, 422)
  const id = uuid()
  await db.prepare(`INSERT INTO fixtures (id, sport_id, stage, venue, starts_at, home_team_id, away_team_id, home, away, predictable, stream_url)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, COALESCE((SELECT name FROM teams WHERE id = ?6), ?8), COALESCE((SELECT name FROM teams WHERE id = ?7), ?9), ?10, ?11)`)
    .bind(id, b.sportId, b.stage, b.venue, new Date(b.startsAt).toISOString(), b.homeTeamId ?? null, b.awayTeamId ?? null, b.home ?? null, b.away ?? null, b.predictable ? 1 : 0, b.streamUrl ?? null).run()
  return c.json(toFixture((await db.prepare(`${FX} WHERE f.id = ?`).bind(id).first<Row>())!), 201)
})

app.openapi(createRoute({
  method: 'patch', path: '/v1/admin/fixtures/{id}', tags: ['admin'], security: bearer,
  request: { params: z.object({ id: z.string() }), body: { content: { 'application/json': { schema: z.object({ status: z.enum(['scheduled', 'live', 'final', 'cancelled']).optional(), homeScore: z.number().int().min(0).optional(), awayScore: z.number().int().min(0).optional(), streamUrl: z.string().url().nullable().optional(), label: z.string().max(40).optional(), homeTeamId: z.string().nullable().optional(), awayTeamId: z.string().nullable().optional() }) } } } },
  responses: { 200: json(Fixture, 'Updated'), 404: json(Err, 'Not found'), 422: json(Err, 'team_mismatch (a team from another sport, or withdrawn)') },
}), async c => {
  const { id } = c.req.valid('param'), b = c.req.valid('json'), u = c.get('user'), db = c.env.DB
  const before = await db.prepare('SELECT * FROM fixtures WHERE id = ?').bind(id).first<Row>()
  if (!before) return c.json({ error: 'not_found' }, 404)
  for (const t of [b.homeTeamId, b.awayTeamId]) if (t && !(await teamFits(db, t, String(before.sport_id)))) return c.json({ error: 'team_mismatch' }, 422)
  const stmts: D1PreparedStatement[] = [db.prepare(`UPDATE fixtures SET status = COALESCE(?, status), home_score = COALESCE(?, home_score), away_score = COALESCE(?, away_score),
    stream_url = CASE WHEN ? THEN ? ELSE stream_url END, updated_at = ? WHERE id = ?`)
    .bind(b.status ?? null, b.homeScore ?? null, b.awayScore ?? null, b.streamUrl !== undefined ? 1 : 0, b.streamUrl ?? null, now(), id)]
  // linking a side to a college team also writes its name into home / away (the plain-text fallback)
  for (const side of ['home', 'away'] as const) {
    const t = side === 'home' ? b.homeTeamId : b.awayTeamId
    if (t === undefined) continue
    stmts.push(db.prepare(`UPDATE fixtures SET ${side}_team_id = ?1, ${side} = COALESCE((SELECT name FROM teams WHERE id = ?1), ${side}), updated_at = ?2 WHERE id = ?3`).bind(t, now(), id))
  }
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
  return c.json(toFixture((await db.prepare(`${FX} WHERE f.id = ?`).bind(id).first<Row>())!), 200)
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
    db.prepare(`${FX} WHERE f.id = ?`).bind(id).first<Row>(),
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
app.doc31('/v1/openapi.json', c => ({ openapi: '3.1.0', info: { title: 'URJA 2027 API', version: '1.2.0' }, servers: [{ url: new URL(c.req.url).origin }] }))

export default app
