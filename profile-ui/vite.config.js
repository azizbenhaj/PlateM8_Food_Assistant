import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { usersApiPlugin } from './scripts/users-api-plugin.js'

export default defineConfig({
  plugins: [react(), usersApiPlugin()],
  server: {
    port: 5173,
    open: true,
  },
})
