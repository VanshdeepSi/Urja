// API smoke suite: the riskiest server paths, against a LOCAL dev API on a freshly seeded database.
// It mutates data (it scores dev-fb-f), so re-seed afterwards: npm run db:seed:local
// Usage: npm run test:smoke [-- http://127.0.0.1:8787]
import assert from 'node:assert/strict'

const base = process.argv[2] || process.env.URJA_API || 'http://127.0.0.1:8787'
const results = []

async function call(method, path, { token, body, headers = {} } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { /* not JSON */ }
  return { status: res.status, json, headers: res.headers }
}
const signIn = async (email, extra = {}) => (await call('POST', '/v1/auth/dev', { body: { email, ...extra } })).json.token

async function check(name, fn) {
  try {
    await fn()
    results.push([true, name])
  } catch (e) {
    results.push([false, name, e.message])
  }
}

const health = await call('GET', '/v1/health').catch(() => null)
if (health?.json?.env !== 'development') {
  console.error(`No local development API at ${base} (start it with npm run dev, after db:migrate:local and db:seed:local).`)
  process.exit(1)
}

const stamp = Date.now()
const org = await signIn(`smoke-org+${stamp}@thapar.edu`, { name: 'Smoke Organiser', role: 'organiser' })
const fan = await signIn(`smoke-fan+${stamp}@thapar.edu`, { name: 'Smoke Fan' })
const dev = await signIn('dev@thapar.edu', { name: 'Aarav Mehta' })

await check('/v1/live: an ETag, and a matching If-None-Match answers 304', async () => {
  const a = await call('GET', '/v1/live')
  assert.equal(a.status, 200)
  const tag = a.headers.get('etag')
  assert.ok(tag, 'ETag header')
  const b = await call('GET', '/v1/live', { headers: { 'if-none-match': tag } })
  assert.equal(b.status, 304)
})

await check('leaderboard: the seeded fan is #14 of 31; updatedAt is the response time', async () => {
  const r = await call('GET', '/v1/leaderboard', { token: dev })
  assert.equal(r.status, 200)
  assert.equal(r.json.me.rank, 14)
  assert.equal(r.json.total, 31)
  assert.ok(Math.abs(Date.parse(r.json.updatedAt) - Date.now()) < 60_000, `updatedAt ${r.json.updatedAt}`)
  assert.ok(r.json.entries.every(e => !/@/.test(e.displayName)), 'no emails')
})

await check('volunteer stamp: the first scan stamps, a repeat answers stamped:false', async () => {
  const pass = await call('GET', '/v1/me/pass', { token: fan })
  assert.equal(pass.status, 200)
  const first = await call('POST', '/v1/volunteer/stamps', { token: org, body: { token: `urja:pass:v1:${pass.json.token}`, era: 'virasat' } })
  assert.equal(first.status, 200)
  assert.equal(first.json.stamped, true)
  const again = await call('POST', '/v1/volunteer/stamps', { token: org, body: { token: pass.json.token, era: 'virasat' } })
  assert.equal(again.json.stamped, false)
})

await check('DELETE a pick after the lock answers 409 locked', async () => {
  const r = await call('DELETE', '/v1/predictions/dev-fb-g4', { token: dev })
  assert.equal(r.status, 409)
  assert.equal(r.json.error, 'locked')
})

await check('registrations follow the sport kind and refuse blank team names', async () => {
  const team = await call('POST', '/v1/registrations', { token: fan, body: { sportId: 'football', members: [] } })
  assert.equal(team.status, 400)
  assert.equal(team.json.error, 'team_required')
  const solo = await call('POST', '/v1/registrations', { token: fan, body: { sportId: 'chess', teamName: 'X', members: [{ name: 'A' }, { name: 'B' }] } })
  assert.equal(solo.status, 400)
  assert.equal(solo.json.error, 'team_not_allowed')
  const blank = await call('POST', '/v1/registrations', { token: fan, body: { sportId: 'basketball', teamName: '   ', members: [{ name: 'A' }] } })
  assert.equal(blank.status, 400)
})

await check('score events: a correction that cannot move the score is refused (422 no_change), nothing recorded', async () => {
  const before = await call('GET', '/v1/fixtures/dev-fb-g4/events')
  const r = await call('POST', '/v1/admin/fixtures/dev-fb-g4/events', { token: org, body: { side: 'away', delta: -1 } })
  assert.equal(r.status, 422)
  assert.equal(r.json.error, 'no_change')
  const after = await call('GET', '/v1/fixtures/dev-fb-g4/events')
  assert.equal(after.json.events.length, before.json.events.length)
})

await check('results: a corrected final re-scores picks; a reopened match stays locked', async () => {
  const id = 'dev-fb-f'
  const put = await call('PUT', `/v1/predictions/${id}`, { token: fan, body: { winner: 'home', margin: '1' } })
  assert.equal(put.status, 200)
  const earned = async () => (await call('GET', '/v1/me', { token: fan })).json.predictions.find(p => p.fixtureId === id).earned
  await call('PATCH', `/v1/admin/fixtures/${id}`, { token: org, body: { status: 'live' } })
  await call('PATCH', `/v1/admin/fixtures/${id}`, { token: org, body: { status: 'final', homeScore: 2, awayScore: 1 } })
  assert.deepEqual(await earned(), { winner: 10, margin: 15 })
  await call('PATCH', `/v1/admin/fixtures/${id}`, { token: org, body: { homeScore: 1, awayScore: 2 } }) // the score was wrong
  assert.deepEqual(await earned(), { winner: 0, margin: 0 })
  await call('PATCH', `/v1/admin/fixtures/${id}`, { token: org, body: { status: 'live' } }) // result withdrawn
  const pending = (await call('GET', '/v1/me', { token: fan })).json.predictions.find(p => p.fixtureId === id)
  assert.equal(pending.outcome, 'pending')
  await call('PATCH', `/v1/admin/fixtures/${id}`, { token: org, body: { status: 'final', homeScore: 3, awayScore: 2 } })
  assert.deepEqual(await earned(), { winner: 10, margin: 15 })
  await call('PATCH', `/v1/admin/fixtures/${id}`, { token: org, body: { status: 'scheduled' } }) // set back after kick-off
  const mine = (await call('GET', '/v1/me', { token: fan })).json.predictions.find(p => p.fixtureId === id)
  assert.equal(mine.locked, true)
  assert.equal((await call('PUT', `/v1/predictions/${id}`, { token: fan, body: { winner: 'away', margin: null } })).status, 409)
  assert.equal((await call('PUT', `/v1/predictions/${id}`, { token: dev, body: { winner: 'away', margin: null } })).status, 409, 'a first pick too')
  assert.equal((await call('DELETE', `/v1/predictions/${id}`, { token: fan })).status, 409)
})

await check('shop: the dev fan redeems the 30-point stickers once; balance drops, rank does not', async () => {
  const before = await call('GET', '/v1/leaderboard', { token: dev })
  const r = await call('POST', '/v1/me/shop/stickers/redeem', { token: dev })
  assert.equal(r.status, 200, JSON.stringify(r.json))
  assert.equal(r.json.item.mine, 'reserved')
  assert.equal(r.json.balance, 30)
  const again = await call('POST', '/v1/me/shop/stickers/redeem', { token: dev })
  assert.equal(again.status, 409); assert.equal(again.json.error, 'already_redeemed')
  const poor = await call('POST', '/v1/me/shop/tee/redeem', { token: dev })
  assert.equal(poor.json.error, 'not_enough_points')
  const gone = await call('POST', '/v1/me/shop/tote/redeem', { token: dev })
  assert.equal(gone.json.error, 'out_of_stock')
  const band = await call('POST', '/v1/me/shop/wristband/redeem', { token: dev })
  assert.equal(band.json.error, 'needs_stamps')
  const after = await call('GET', '/v1/leaderboard', { token: dev })
  assert.equal(after.json.me.rank, before.json.me.rank, 'redeeming never costs a place')
  assert.equal(after.json.me.points, before.json.me.points)
  const me = await call('GET', '/v1/me', { token: dev })
  assert.equal(me.json.points, 30); assert.equal(me.json.pointsEarned, 60)
  const hist = await call('GET', '/v1/me/points', { token: dev })
  assert.equal(hist.json.spent, 30); assert.equal(hist.json.entries[0].refLabel, 'Sticker pack')
})

await check('shop: a reservation can be cancelled (points back), and a volunteer hands one over', async () => {
  const c = await call('POST', '/v1/me/shop/stickers/cancel', { token: dev })
  assert.equal(c.status, 200); assert.equal(c.json.balance, 60); assert.equal(c.json.item.mine, null)
  await call('POST', '/v1/me/shop/stickers/redeem', { token: dev })
  const pass = await call('GET', '/v1/me/pass', { token: dev })
  const look = await call('POST', '/v1/volunteer/handover', { token: org, body: { token: pass.json.token } })
  assert.equal(look.status, 200); assert.deepEqual(look.json.items.map(i => i.status), ['reserved'])
  const give = await call('POST', '/v1/volunteer/handover', { token: org, body: { token: pass.json.token, goodieId: 'stickers' } })
  assert.equal(give.json.handedOver, true); assert.equal(give.json.items[0].status, 'collected')
  assert.equal((await call('POST', '/v1/me/shop/stickers/cancel', { token: dev })).status, 404, 'a collected item cannot be cancelled')
})

await check('teams: a confirmed team registration becomes a college team; withdrawing hides it', async () => {
  const reg = await call('POST', '/v1/registrations', { token: fan, body: { sportId: 'volleyball', teamName: 'Smoke Six', college: 'Smoke College', members: [{ name: 'A' }] } })
  assert.equal(reg.status, 201); assert.equal(reg.json.college, 'Smoke College')
  const none = await call('GET', '/v1/teams?sport=volleyball')
  assert.ok(!none.json.some(t => t.name === 'Smoke Six'), 'not a team until confirmed')
  const ok = await call('PATCH', `/v1/admin/registrations/${reg.json.id}`, { token: org, body: { status: 'confirmed' } })
  assert.equal(ok.status, 200); assert.equal(ok.json.team.college, 'Smoke College')
  const listed = await call('GET', '/v1/teams?sport=volleyball')
  assert.ok(listed.json.some(t => t.name === 'Smoke Six' && t.source === 'registration'))
  await call('DELETE', `/v1/registrations/${reg.json.id}`, { token: fan })
  assert.ok(!(await call('GET', '/v1/teams?sport=volleyball')).json.some(t => t.name === 'Smoke Six'))
})

await check('standings and college leaderboard: Thapar leads the seeded results; a team from another sport is refused', async () => {
  const st = await call('GET', '/v1/standings')
  assert.equal(st.json.entries[0].college, 'Thapar Institute of Engineering & Technology')
  assert.equal(st.json.entries[0].points, 9)
  const cr = await call('GET', '/v1/standings?sport=cricket')
  assert.ok(cr.json.entries.every(e => e.played <= 1))
  const col = await call('GET', '/v1/leaderboard/colleges', { token: dev })
  assert.ok(col.json.entries.length >= 3); assert.ok(col.json.entries.some(e => e.isMine))
  const bad = await call('PATCH', '/v1/admin/fixtures/dev-cr-sf1', { token: org, body: { homeTeamId: 'dev-t-fb-pec' } })
  assert.equal(bad.status, 422)
})

for (const [ok, name, err] of results) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${err ? `\n     ${err}` : ''}`)
const failed = results.filter(r => !r[0]).length
console.log(`\n${results.length - failed} passed, ${failed} failed (re-seed the local database before using it again)`)
process.exit(failed ? 1 : 0)
