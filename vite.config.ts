import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/MocaLocus/',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'manifest.webmanifest', 'pwa-192.png', 'pwa-512.png'],
      manifest: {
        name: 'MocaLocus',
        short_name: 'MocaLocus',
        description: 'Roguelike action RPG in the Interdimensional Hub City',
        theme_color: '#2a1a3d',
        background_color: '#1a0f28',
        display: 'standalone',
        start_url: '/MocaLocus/',
        scope: '/MocaLocus/',
        icons: [
          {
            src: 'pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      },
    }),
  ],
});