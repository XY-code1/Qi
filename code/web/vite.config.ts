import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const apiTarget = process.env.VITE_API_TARGET || 'http://localhost:8787'

export default defineConfig({
  plugins: [vue()],
  server: {
    host: true,
    port: Number(process.env.VITE_PORT || 5180),
    strictPort: true,
    hmr: { host: 'localhost' },
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        ws: true,
      },
      '/uploads': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
})
