import { useEffect } from 'react'

/** The colour the browser paints above the page (the status bar area): the top of the mint glow. */
export const TOP_TINT = { mint: '#ddf1e5', peach: '#f5e0da' } as const

function setTint(color: string) {
  if (typeof document === 'undefined') return
  // iPhone Safari (iOS 26 on) ignores theme-color and paints the strip above the page, and any
  // pull-down overscroll, with the page's own background: give that the same colour as the glow.
  document.documentElement.style.backgroundColor = color
  // Full-screen panels use it as their background colour, which Safari also paints that strip with (index.css).
  document.documentElement.style.setProperty('--top-tint', color)
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
  }
  meta.content = color
}

/** While a screen with its own glow is open, the bar above the page matches it; mint again when it closes. */
export function useTopTint(color: string, rest: string = TOP_TINT.mint) {
  useEffect(() => {
    setTint(color)
    return () => setTint(rest)
  }, [color, rest])
}
