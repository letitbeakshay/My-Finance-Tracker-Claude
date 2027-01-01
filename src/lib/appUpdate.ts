import { registerSW } from 'virtual:pwa-register'
import { somethingOpen } from './backStack'

/** How often an open app looks for a newer version. */
const EVERY_MS = 5 * 60_000

let onHome = false
/** The app says whether Home is showing, signed in and past the welcome steps. */
export const showingHome = (yes: boolean) => {
  onHome = yes
}

/**
 * Keeps the app on the newest version, also when it is added to the Home Screen.
 * The app keeps a copy of itself so it opens offline, and only looked for a new one on a cold start. iPhone
 * mostly resumes a Home Screen app from memory instead, so it could stay on an old version for days.
 * Now it looks whenever it comes back to the screen, and every few minutes while open.
 *
 * It never reloads under someone's finger: a new version waits until the app is put away on Home with nothing open
 * (never on sign-in, the welcome steps or a half-filled expense). Opening the app afresh always starts the newest version that has arrived.
 */
export function keepAppFresh() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  let waiting = false
  const reloadIfAway = () => {
    if (waiting && document.visibilityState === 'hidden' && onHome && !somethingOpen()) window.location.reload()
  }
  document.addEventListener('visibilitychange', reloadIfAway)
  // A part that was not loaded yet (the PDF reader) belongs to the old version and is gone: only the new one can get it.
  window.addEventListener('vite:preloadError', () => waiting && window.location.reload())

  registerSW({
    immediate: true,
    onNeedReload() {
      waiting = true
      reloadIfAway()
    },
    onRegisteredSW(url, registration) {
      if (!registration) return
      let last = 0
      const check = async () => {
        if (registration.installing || !navigator.onLine || Date.now() - last < 15_000) return
        last = Date.now()
        try {
          // Only ask for an update when the server answers, so being offline never breaks the copy we have.
          const res = await fetch(url, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } })
          if (res.status === 200) await registration.update()
        } catch {
          // Offline or the server is busy: try again next time.
        }
      }
      setInterval(() => void check(), EVERY_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void check()
      })
      window.addEventListener('pageshow', () => void check())
      window.addEventListener('online', () => void check())
    },
  })
}
