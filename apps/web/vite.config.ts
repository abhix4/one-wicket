import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function readOrigin(key: string, value: string | undefined, protocols: string[]) {
  if (!value) return
  const url = URL.parse(value)
  if (!url || !protocols.includes(url.protocol) || value.replace(/\/$/, '') !== url.origin)
    throw new Error(`${key} must be a complete origin without a path, query or credentials`)
  return url
}

export default defineConfig(({ mode }) => {
  const { DEV_WORKER_URL, VITE_API_URL, VITE_WS_URL } = loadEnv(mode, '.', ['DEV_', 'VITE_'])
  const api = readOrigin('VITE_API_URL', VITE_API_URL, ['http:', 'https:'])
  const ws = readOrigin('VITE_WS_URL', VITE_WS_URL, ['ws:', 'wss:'])
  if (ws && (ws.hostname !== api?.hostname || ws.protocol !== api.protocol.replace('http', 'ws')))
    throw new Error(
      'VITE_WS_URL must match the hostname and security of VITE_API_URL for guest cookies',
    )
  return {
    plugins: [react(), tailwindcss()],
    server: {
      strictPort: true,
      proxy: DEV_WORKER_URL ? { '/api': { target: DEV_WORKER_URL, ws: true } } : undefined,
    },
    build: {
      rollupOptions: {
        output: {
          // Cache Three independently of changes to our shaders or scene.
          manualChunks(id) {
            if (id.endsWith('/three/build/three.core.js')) return 'three-core'
            if (id.endsWith('/three/build/three.module.js')) return 'three-renderer'
          },
        },
      },
    },
  }
})
