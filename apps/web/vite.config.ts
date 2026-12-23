import { fileURLToPath } from 'node:url'
import { mergeConfig } from 'vite'
import festival from './redesign/vite.config.ts'

// Serve the redesign at the usual web ports and publish to both Workers' asset directory.
export default mergeConfig(festival, {
  server: { port: 5173 },
  preview: { port: 4173 },
  cacheDir: fileURLToPath(new URL('./node_modules/.vite', import.meta.url)),
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
  },
})
