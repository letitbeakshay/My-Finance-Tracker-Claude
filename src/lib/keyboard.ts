/**
 * Keeps the app inside the part of the screen the keyboard leaves free.
 *
 * Android shrinks the page for the keyboard by itself (interactive-widget in index.html). iPhone does not: it slides the
 * whole page up behind the keyboard, so the box being typed in can leave the screen and the page below it cannot be
 * scrolled, and after typing the page may stay shifted. So while the keyboard is open this measures what can really be
 * seen and hands it to index.css (--vv-top, --vv-bottom, --app-h), where full-screen pages and sheets use it.
 */
const TYPES_TEXT = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=file]):not([type=date]):not([type=range]), textarea, [contenteditable=true]'

/** Anything smaller than this is the browser's own bar coming and going, not a keyboard. */
const MIN_KEYBOARD = 120

export function followKeyboard() {
  const vv = window.visualViewport
  if (!vv) return
  const root = document.documentElement

  // What "fixed, top to bottom" means to this browser right now: the yardstick everything is measured against.
  const probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;top:0;bottom:0;left:0;width:0;visibility:hidden;pointer-events:none'
  document.body.append(probe)

  let tallest = 0
  let width = 0
  let open = false
  let startY = 0
  let frame = 0

  const typing = () => {
    const el = document.activeElement
    return el instanceof HTMLElement && el.matches(TYPES_TEXT) ? el : null
  }

  function measure() {
    frame = 0
    if (!vv) return
    // Pinched in: the person is looking closer, not typing behind a keyboard.
    if (vv.scale > 1.05) return
    if (width !== window.innerWidth) {
      width = window.innerWidth
      tallest = 0
    }
    tallest = Math.max(tallest, vv.height)
    const el = typing()
    const now = !!el && tallest - vv.height > MIN_KEYBOARD
    if (now) {
      const fixed = probe.getBoundingClientRect()
      const top = Math.max(0, vv.offsetTop)
      root.style.setProperty('--vv-top', `${Math.round(top)}px`)
      root.style.setProperty('--vv-bottom', `${Math.max(0, Math.round(fixed.height - top - vv.height))}px`)
      root.style.setProperty('--app-h', `${Math.round(vv.height)}px`)
    }
    if (now !== open) {
      open = now
      root.toggleAttribute('data-keyboard', now)
      if (!now) closed()
      // The page has just changed size: bring the box into view once it has settled.
      else if (el) requestAnimationFrame(() => reveal(el))
    }
  }

  function closed() {
    for (const name of ['--vv-top', '--vv-bottom', '--app-h']) root.style.removeProperty(name)
    // iPhone can leave the page pushed up after the keyboard goes.
    if (vv!.offsetTop > 1 || Math.abs(window.scrollY - startY) > 1) window.scrollTo(0, startY)
  }

  const later = () => {
    if (!frame) frame = requestAnimationFrame(measure)
  }
  vv.addEventListener('resize', later)
  vv.addEventListener('scroll', later)
  document.addEventListener('focusin', (e) => {
    if (!open) startY = window.scrollY
    later()
    // Going from one box to the next while the keyboard stays up.
    if (open && e.target instanceof HTMLElement && e.target.matches(TYPES_TEXT)) {
      const el = e.target
      setTimeout(() => document.activeElement === el && reveal(el), 60)
    }
  })
  // Wait for the next box to take the focus before deciding the keyboard is going.
  document.addEventListener('focusout', () => setTimeout(later, 120))
  // The person scrolled the page themselves while typing: leave them where they are.
  window.addEventListener('touchmove', () => open && setTimeout(() => (startY = window.scrollY), 0), { passive: true })
  later()
}

/** Scrolls only the page or sheet around a box, and only when the box is not fully in view. */
function reveal(el: HTMLElement) {
  const GAP = 20
  let pinned = false
  for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
    const style = getComputedStyle(box)
    pinned ||= style.position === 'fixed'
    if (!/(auto|scroll)/.test(style.overflowY) || box.scrollHeight <= box.clientHeight + 1) continue
    const a = el.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    if (a.top < b.top + GAP) box.scrollTop += a.top - b.top - GAP
    else if (a.bottom > b.bottom - GAP) box.scrollTop += Math.min(a.bottom - b.bottom + GAP, a.top - b.top - GAP)
    return
  }
  // A page that scrolls as a whole.
  const vv = window.visualViewport
  if (pinned || !vv) return
  const r = el.getBoundingClientRect()
  const over = r.bottom - (vv.offsetTop + vv.height - GAP)
  if (over > 0) window.scrollBy(0, Math.min(over, r.top - vv.offsetTop - GAP))
  else if (r.top < vv.offsetTop + GAP) window.scrollBy(0, r.top - vv.offsetTop - GAP)
}
