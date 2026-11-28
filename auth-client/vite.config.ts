import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Long-lived vendor chunks: they change far less often than app code,
        // so browsers keep them cached across releases.
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (/[\\/](@mui|@emotion)[\\/]/.test(id)) return 'mui'
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react'
          if (/[\\/](zod|react-hook-form|@hookform)[\\/]/.test(id)) return 'forms'
        },
      },
    },
  },
})
