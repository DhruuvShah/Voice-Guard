import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Preserve the browser host for the API's same-origin check.
const api = { target: 'http://127.0.0.1:8765', changeOrigin: false }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    fs: { allow: ['.', '../node_modules'] },
    host: '127.0.0.1',
    proxy: { '/api': api, '/demo': api },
  },
})
