import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import type { Connect, Plugin } from 'vite'

// Clean URLs for the inner pages (/sports, /gallery …): they all render from site.html. The home page (/) keeps the 3D
// entry (index.html). Same rewrite in dev and in `vite preview`; a static host needs the equivalent rewrite rule.
export const PAGES = ['live', 'goodies', 'admin', 'sports', 'schedule', 'map', 'gallery', 'contact', 'login', 'privacy'] as const
export const HOME_ROUTES = ['predictions', 'checkin', 'check-in', 'campus'] as const
const rewrite: Connect.NextHandleFunction = (req, res, next) => {
  const path = (req.url ?? '').split('?')[0].replace(/\/$/, '')
  const q = req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''
  const redirect = path === '/faq' ? '/contact' + q + '#faq'
    : path === '/leaderboard' ? '/live' + q + '#leaderboard'
    : path === '/events' ? '/sports' + q
    : path === '/register' ? '/login'
    : path === '/team' ? '/contact' : null
  if (redirect) {
    res.writeHead(301, { Location: redirect })
    res.end()
    return
  }
  if ((PAGES as readonly string[]).includes(path.slice(1))) req.url = '/site.html' + q
  else if ((HOME_ROUTES as readonly string[]).includes(path.slice(1))) req.url = '/index.html' + q
  next()
}
const cleanUrls = (): Plugin => ({
  name: 'urja-clean-urls',
  configureServer(server) { server.middlewares.use(rewrite) },
  configurePreviewServer(server) { server.middlewares.use(rewrite) },
})

export default defineConfig({
  plugins: [react(), cleanUrls()],
  assetsInclude: ['**/*.glsl'],
  build: {
    // WebGL2 ships in Safari 15, but class static blocks (three r187 uses them) only parse from Safari 16.4: lower
    // them (and anything else newer than these engines) so every chunk parses wherever the page can run at all.
    target: ['es2021', 'safari15', 'chrome100', 'firefox100'],
    // The largest chunk is the three + postprocessing vendor group (~810 kB min, ~200 kB gzip); app code stays ~230 kB.
    chunkSizeWarningLimit: 900,
    // Vendor groups: the app code changes far more often than three / React / GSAP, so these cache across deploys
    // and download in parallel (Vite adds <link rel="modulepreload"> for each). No group is over ~800 kB.
    rolldownOptions: {
      input: { main: 'index.html', site: 'site.html' },
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/](three|postprocessing)[\\/]/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|@react-three|its-fine|zustand|suspend-react|react-use-measure)[\\/]/ },
            { name: 'motion', test: /node_modules[\\/](gsap|@gsap|lenis)[\\/]/ },
          ],
        },
      },
    },
  },
})
