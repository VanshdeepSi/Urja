// Clean URLs on static hosting: every inner page (/events, /gallery …) is served from a copy of site.html named after
// the route (events.html …). Cloudflare's asset handling serves /events from events.html.
import fs from 'node:fs'
const PAGES = ['events', 'schedule', 'gallery', 'team', 'faq', 'contact', 'register', 'privacy']
const src = fs.readFileSync('dist/site.html', 'utf8')
for (const p of PAGES) fs.writeFileSync(`dist/${p}.html`, src)
console.log(`postbuild: wrote ${PAGES.length} page entries`)
