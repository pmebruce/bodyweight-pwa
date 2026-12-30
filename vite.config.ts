import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const base = '/bodyweight-pwa/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png'],
      manifest: {
        name: '徒手健身',
        short_name: '徒手健身',
        description: '不需器材的徒手健身訓練：動作庫、訓練計畫、計時器與紀錄。',
        lang: 'zh-TW',
        dir: 'ltr',
        start_url: base,
        scope: base,
        id: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b0b10',
        theme_color: '#0b0b10',
        categories: ['health', 'fitness', 'sports'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globIgnores: ['movement3d/coach/part*.bin', '**/node_modules/**/*'],
        globPatterns: ['atlas/*.webp', '**/*.{js,css,html,svg,png,ico,webmanifest,bin,txt,json}'],
        navigateFallback: `${base}index.html`,
        // The embedded viewer is a separate document, never the React app shell.
        navigateFallbackDenylist: [/\/movement3d\//],
        ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^(exercise|support|playing|t|hud|preview)$/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: { host: true },
  preview: { host: true, port: 4173, strictPort: true, allowedHosts: true },
})
