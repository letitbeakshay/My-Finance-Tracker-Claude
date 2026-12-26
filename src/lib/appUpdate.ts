import { registerSW } from 'virtual:pwa-register'

/** How often an open app looks for a newer version. */
const EVERY_MS = 5 * 60_000

/**
 * Keeps the app on the newest version, also when it is added to the Home Screen.
 * The app keeps a copy of itself so it opens offline, and only looked for a new one on a cold start. iPhone
 * mostly resumes a Home Screen app from memory instead, so it could stay on an old version for days.
 * Now it looks whenever it comes back to the screen, and every few minutes while open; a new version takes over
 * and the app reloads into it (registerType 'autoUpdate' in vite.config.ts).
 */
export function keepAppFresh() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  registerSW({
    immediate: true,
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
