import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // The app imports itself as `@/...`. Vitest does not read tsconfig paths, so
  // without this a test cannot import a route handler - the handler's own
  // `@/lib/...` imports fail to resolve. Done here rather than by adding
  // vite-tsconfig-paths, which is a dependency for one line.
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, '.') },
  },
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 20000, // real network calls to Supabase
  },
})
