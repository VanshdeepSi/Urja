// QA dev server without HMR: pages never hot-reload while other engineers save files, so captures stay stable.
// Each new page load still gets fresh code (the watcher keeps invalidating modules).
// Usage: npx vite --config scripts/vite.nohmr.config.mjs --host 127.0.0.1 --port <port> --strictPort --bypass-lock
import { defineConfig, mergeConfig } from 'vite'
import base from '../vite.config.ts'
export default mergeConfig(base, defineConfig({ server: { hmr: false } }))
