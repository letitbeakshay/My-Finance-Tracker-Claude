import { useSyncExternalStore } from 'react'

/**
 * Putting the web app on the home screen (or the dock) so it opens like an app.
 * Chrome, Edge and Android offer a one-tap install through `beforeinstallprompt`; Safari has no such event,
 * so there we show the steps instead.
 */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Keep the browser's own mini bar away; the app offers the install at a calmer moment.
    e.preventDefault()
    deferred = e as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    deferred = null
    notify()
  })
}

/** True when the app is already running from the home screen or dock. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return installed || nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true
}

export type InstallPlatform = 'ios' | 'android' | 'mac-safari' | 'desktop' | 'other'

/** Which set of steps to show. iPads report themselves as Macs, so touch support tells them apart. */
export function installPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'other'
  const ua = navigator.userAgent
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) return 'ios'
  if (/Android/.test(ua)) return 'android'
  const safari = /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\/|OPR\//.test(ua)
  if (/Macintosh/.test(ua) && safari) return 'mac-safari'
  if (/Chrome\/|Edg\//.test(ua)) return 'desktop'
  return 'other'
}

/** Shows the browser's install dialog when it offered one. Resolves to whether the person said yes. */
export async function promptInstall(): Promise<boolean> {
  const ev = deferred
  if (!ev) return false
  await ev.prompt()
  const { outcome } = await ev.userChoice
  deferred = null
  if (outcome === 'accepted') installed = true
  notify()
  return outcome === 'accepted'
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const snapshot = () => `${deferred ? 1 : 0}${isStandalone() ? 1 : 0}`

/** Whether a one-tap install is on offer, and whether the app is already installed (re-renders as either changes). */
export function useInstall() {
  const key = useSyncExternalStore(subscribe, snapshot, () => '00')
  return { canPrompt: key[0] === '1', standalone: key[1] === '1' }
}
