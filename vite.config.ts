import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves the app from https://<user>.github.io/<repo>/ so the
// build needs a matching base or every asset path 404s. Override with
// BASE_PATH=/ when hosting at a domain root.
const base = process.env.BASE_PATH ?? '/mathquest/'

// A verifiable build identifier, shown in the parent view. GITHUB_SHA is set
// automatically by Actions; the git command is the local-dev fallback. This
// exists specifically so "am I on the latest version" has a definite answer
// instead of a guess — compare what's shown against the commit just pushed.
function buildId(): string {
  const sha = process.env.GITHUB_SHA ?? tryGit('rev-parse --short HEAD') ?? 'dev'
  const short = sha.length > 7 ? sha.slice(0, 7) : sha
  return `${short} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
}

function tryGit(args: string): string | null {
  try {
    return execSync(`git ${args}`, { encoding: 'utf8' }).trim()
  } catch {
    return null
  }
}

export default defineConfig({
  base,
  define: {
    __BUILD_ID__: JSON.stringify(buildId()),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'MathQuest',
        short_name: 'MathQuest',
        description: 'Adaptive mental math practice',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#0f172a',
        theme_color: '#0f172a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // KenKen (public/kenken) is a separate app with its own service worker.
        globIgnores: ['kenken/**'],
        navigateFallbackDenylist: [/\/kenken(\/|$)/],
        cleanupOutdatedCaches: true,
        // The app makes no network calls, so the precache is the whole app.
        navigateFallback: base + 'index.html',
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    environmentMatchGlobs: [
      ['src/**/*.test.tsx', 'jsdom'],
      ['src/store/**/*.test.ts', 'jsdom'],
    ],
    setupFiles: ['src/test-setup.ts'],
  },
})
