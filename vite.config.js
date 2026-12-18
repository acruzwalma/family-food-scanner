import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative paths, so the built site works at a domain root or in a sub-folder.
  base: './',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'Family Food Scanner',
        short_name: 'Food Scanner',
        description: 'Scan foods and see how healthy they are, with allergy warnings.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,wasm}'],
        // The text-reading files are large and only needed for label photos: fetch them on first use.
        globIgnores: ['ocr/**'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            // Product photos: the address changes whenever the photo does, so a kept copy never goes stale.
            // Full-size photos are left out, since they can be large.
            urlPattern: ({ url }) => url.hostname === 'images.openfoodfacts.org' && !url.pathname.endsWith('.full.jpg'),
            handler: 'CacheFirst',
            options: { cacheName: 'product-photos', expiration: { maxEntries: 400, maxAgeSeconds: 60 * 24 * 3600 }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/ocr/'),
            handler: 'CacheFirst',
            options: { cacheName: 'ocr-files', expiration: { maxEntries: 8 } },
          },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.js'] },
});
