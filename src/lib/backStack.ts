import { useEffect, useRef } from 'react'

/**
 * The phone's Back button (and the swipe from the edge) does what it does in any app: closes the sheet on top, then goes
 * back a page, and only leaves from Home. Each open page or sheet adds itself here, and the browser's history is kept as
 * deep as this list, so a Back press takes one away.
 */
interface Entry {
  close: () => void
}

const stack: Entry[] = []
/** True while a page or sheet is open on top of the main pages. */
export const somethingOpen = () => stack.length > 0

const depthOf = (state: unknown) => (state as { fpDepth?: number } | null)?.fpDepth ?? 0

/** How deep the history was when the app opened (not 0 after a reload), and how deep it is now. */
let base = 0
let depth = 0
let started = false
let timer: ReturnType<typeof setTimeout> | undefined

function start() {
  if (started) return
  started = true
  base = depth = depthOf(history.state)
  // The app places each page itself; the browser guessing a scroll position makes pages jump.
  history.scrollRestoration = 'manual'
  window.addEventListener('popstate', () => {
    depth = depthOf(history.state)
    if (depth < base) base = depth
    while (stack.length > depth - base) stack.pop()!.close()
    settle()
  })
}

/** Closed from inside the app: drop the history entries that are no longer needed, once things are quiet. */
function settle() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    const extra = depth - base - stack.length
    if (extra > 0) history.go(-extra)
  }, 300)
}

/** While `active`, a Back press runs `onBack` instead of leaving. */
export function useBack(active: boolean, onBack: () => void) {
  const latest = useRef(onBack)
  useEffect(() => {
    latest.current = onBack
  })
  useEffect(() => {
    if (!active) return
    start()
    const entry: Entry = { close: () => latest.current() }
    stack.push(entry)
    while (depth - base < stack.length) {
      depth++
      history.pushState({ fpDepth: depth }, '')
    }
    return () => {
      const at = stack.indexOf(entry)
      if (at >= 0) stack.splice(at, 1)
      settle()
    }
  }, [active])
}
