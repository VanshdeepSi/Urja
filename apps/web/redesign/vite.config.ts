import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// Shared with the deployed web build. The standalone preview keeps its own port and output.
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const local = { host: '127.0.0.1', port: 5400, strictPort: true }
export default defineConfig({
  root: here('./'),
  publicDir: here('../public'),
  envDir: here('../'),
  plugins: [react()],
  server: { ...local, fs: { allow: [here('../')] } },
  preview: local,
  build: {
    target: ['es2021', 'safari15', 'chrome100', 'firefox100'],
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/](three|postprocessing)[\\/]/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ]
        }
      }
    }
  }
})
