import fs from 'node:fs'

// Include the font licences alongside the existing public font notices.
for (const file of fs.readdirSync('redesign/media/fonts')) {
  if (file.endsWith('-OFL.txt')) fs.copyFileSync(`redesign/media/fonts/${file}`, `dist/fonts/${file}`)
}

// Cloudflare serves clean URLs from .html files and preserves real 404s.
// All pages boot through entry.ts, which selects the view from the request path.
const routes = [
  'live', 'predictions', 'move', 'leaderboard', 'goodies', 'admin', 'sports',
  'map', 'gallery', 'contact', 'login', 'privacy', 'campus', 'journey',
  'schedule', 'checkin', 'check-in',
]
const canonical = { schedule: 'sports', checkin: '', 'check-in': '', campus: '', journey: '' }
const html = fs.readFileSync('dist/index.html', 'utf8')
for (const route of routes) {
  const url = 'https://urja.athrv.dev/' + (canonical[route] ?? route)
  const page = html.replaceAll('="https://urja.athrv.dev/"', `="${url}"`)
  fs.writeFileSync(`dist/${route}.html`, page)
}
console.log(`postbuild: wrote ${routes.length} festival routes`)
