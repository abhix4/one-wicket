import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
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
})
