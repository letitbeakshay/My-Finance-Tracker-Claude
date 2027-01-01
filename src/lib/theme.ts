import { onLook, readLook, type Look } from './look'
import { darkCss } from './tones'

/** The browser / phone toolbar colour: the same flat colour as the page, so no band shows above it. */
const TOOLBAR: Record<Look, string> = { light: '#f3f4f1', dark: '#121816' }

function paint(look: Look) {
  document.documentElement.dataset.theme = look
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', TOOLBAR[look])
}

/** Puts Light or Dark on the page and keeps it in step with Settings. The named colours are in index.css, the rest in tones.ts. */
export function startTheme() {
  const style = document.createElement('style')
  style.textContent = darkCss()
  document.head.append(style)
  paint(readLook())
  onLook(paint)
}
