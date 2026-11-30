// Refreshes packages/contract/openapi.json from a running API (npm run dev first).
// Usage: npm run contract [-- http://127.0.0.1:8787]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const base = process.argv[2] || process.env.URJA_API || 'http://127.0.0.1:8787'
const res = await fetch(`${base}/v1/openapi.json`)
if (!res.ok) { console.error(`GET ${base}/v1/openapi.json -> ${res.status}`); process.exit(1) }
const doc = await res.json()
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../packages/contract/openapi.json')
fs.writeFileSync(out, JSON.stringify(doc))
console.log(`wrote ${out} (${Object.keys(doc.paths).length} paths)`)
