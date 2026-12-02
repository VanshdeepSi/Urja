// Clean URLs on static hosting: inner pages serve site.html; deep festival routes (/live, /predictions,
// /checkin, /goodies, /campus) serve index.html so Header.tsx scrolls smoothly to that section.
import fs from 'node:fs'
const PAGES = ['events', 'schedule', 'map', 'gallery', 'team', 'faq', 'contact', 'register', 'privacy']
const HOME_ROUTES = ['live', 'predictions', 'checkin', 'check-in', 'goodies', 'campus']
const siteSrc = fs.readFileSync('dist/site.html', 'utf8')
const homeSrc = fs.readFileSync('dist/index.html', 'utf8')
// each page names itself as canonical (site.html carries /events as a placeholder)
for (const p of PAGES) fs.writeFileSync(`dist/${p}.html`, siteSrc.replace('https://urja.athrv.dev/events"', `https://urja.athrv.dev/${p === 'schedule' ? 'events' : p}"`))
for (const r of HOME_ROUTES) fs.writeFileSync(`dist/${r}.html`, homeSrc)
console.log(`postbuild: wrote ${PAGES.length} site entries + ${HOME_ROUTES.length} home deep-routes`)
