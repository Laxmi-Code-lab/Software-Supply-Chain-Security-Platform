import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    proxy: {
      '/api': {
        // Point to the backend port used by the concurrently dev server.
        // Updated to current running port to avoid "No response from server" in the dashboard.
        target: 'http://localhost:37378',
        changeOrigin: true,
      },
    },
  },
})

