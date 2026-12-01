#!/usr/bin/env node
// Puts the Expo app's web build (mobile/dist, built with EXPO_BASE_URL=/preview) at /preview/ on
// faithfulportion.site, next to the live app at /app/. Run after arrange-site.mjs.
//
// GitHub Pages has no per-folder fallback, so a reload on /preview/insights would 404. The site's 404.html
// therefore carries the preview page: on /preview/... it starts the preview, which shows the right screen;
// anywhere else it sends people to the front page.

import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const src = join('mobile', 'dist')
const out = join('dist', 'preview')
if (!existsSync(join(src, 'index.html'))) {
  console.error('Run `npx expo export -p web` in mobile/ first (mobile/dist/index.html is missing).')
  process.exit(1)
}
cpSync(src, out, { recursive: true })

// A preview: keep it out of search results.
const page = readFileSync(join(out, 'index.html'), 'utf8').replace('<head>', '<head><meta name="robots" content="noindex, nofollow" />')
writeFileSync(join(out, 'index.html'), page)

const notFound = page.replace(
  '<head>',
  `<head><script>if (!location.pathname.startsWith('/preview')) location.replace('/')</script>`,
)
writeFileSync(join('dist', '404.html'), notFound)
console.log('Preview added at /preview/.')
