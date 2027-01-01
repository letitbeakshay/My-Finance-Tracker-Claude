import { defineConfig } from 'vite'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const base = process.env.VITE_BASE_PATH || '/'

export default defineConfig({
  base,
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  build: {
    rollupOptions: {
      // The app, the public landing page with the waiting list at /welcome/, the admin panel at /admin/ and the product board at /prod-progress/.
      input: {
        main: path.resolve(__dirname, 'index.html'),
        welcome: path.resolve(__dirname, 'welcome/index.html'),
        admin: path.resolve(__dirname, 'admin/index.html'),
        'admin-board': path.resolve(__dirname, 'prod-progress/index.html'),
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registered in src/lib/appUpdate.ts, which also keeps a Home Screen app up to date.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Faithful Portion',
        short_name: 'Faithful Portion',
        description: 'A simple way to track what you spend. One intentional entry at a time.',
        theme_color: '#f3f4f1',
        background_color: '#f3f4f1',
        display: 'standalone',
        orientation: 'portrait',
        shortcuts: [
          { name: 'Add expense', short_name: 'Expense', description: 'Log an expense', url: './?action=add', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Add income', short_name: 'Income', description: 'Record income', url: './?action=income', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Dashboard', short_name: 'Dashboard', description: 'See your money', url: './?view=data', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Let the landing page load as itself instead of the app's offline page.
        navigateFallbackDenylist: [/\/welcome(\/|$)/, /\/admin(\/|$)/, /\/prod-progress(\/|$)/],
        // The admin panel and product board are not part of the app people install.
        globIgnores: ['**/node_modules/**/*', 'admin/**', 'prod-progress/**', 'assets/admin-*', 'assets/Gate-*'],
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2}'],
        // A new version takes over at once and old copies are cleared away.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
