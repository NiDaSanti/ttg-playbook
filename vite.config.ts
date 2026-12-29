import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  // Shows the messages from src/log.ts, and any errors, in the terminal too.
  server: { forwardConsole: { unhandledErrors: true, logLevels: ['info', 'warn', 'error'] } },
  // Some tests run hundreds of plays, which is slow while all the others are running too.
  test: { testTimeout: 20_000 },
})
