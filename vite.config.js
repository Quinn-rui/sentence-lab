import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/sentence-lab/',
  build: { target: 'safari16.4' },
  plugins: [
    react(),
    VitePWA({
      includeAssets: ['*.png'],
      manifest: {
        id: './',
        name: 'Sentence Lab 2.3.1',
        short_name: 'Sentence Lab',
        description: '六级中译英练习与间隔复习',
        lang: 'zh-CN',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f6f5fb',
        theme_color: '#f6f5fb',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { navigateFallback: '/sentence-lab/index.html', cleanupOutdatedCaches: true },
    }),
  ],
})
