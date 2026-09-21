import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],

  /**
   * The dashboard is served by Express at `/admin`, so built asset URLs must carry that prefix or the
   * browser would request them from the site root. In dev the server runs at the origin root, so
   * `import.meta.env.BASE_URL` is `/` and the router's basename adapts (see `src/routes/router.tsx`).
   */
  base: '/admin/',

  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Types only — resolved for the type checker, and inlined to nothing at build time because
      // `@aura/contracts` has no runtime code.
      '@aura/contracts': fileURLToPath(new URL('../../packages/contracts/index.d.ts', import.meta.url)),
    },
  },

  server: {
    port: 5173,
    /**
     * Proxying the API keeps development same-origin, which matters because the session cookie is
     * `SameSite=Strict`: without this the browser would treat :5173 and the API's port as different
     * sites and never send the cookie.
     *
     * The target must match `PORT` in `apps/api/.env.development.local` (3010). If they disagree, the
     * dashboard silently talks to whatever else owns the port — or to nothing at all — and every admin
     * request fails in a way that looks like a server bug.
     */
    proxy: {
      '/api': { target: 'http://localhost:3010', changeOrigin: false },
    },
  },

  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Source maps would expose component structure to anyone who can reach the dashboard.
    sourcemap: false,
  },

  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      // Generated primitives and test scaffolding are not our code to cover.
      exclude: ['src/components/ui/**', 'src/test/**', 'src/main.tsx', 'src/**/*.d.ts'],
    },
  },
});
