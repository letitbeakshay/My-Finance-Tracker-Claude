import { APP_NAME } from './config'

/**
 * The words for putting the web app on the home screen or dock, for each browser. Plain data with no browser
 * listeners, so the phone app's web build can show the same steps.
 */
export type InstallPlatform = 'ios' | 'android' | 'mac-safari' | 'desktop' | 'other'

/** Which set of steps to show. iPads report themselves as Macs, so touch support tells them apart. */
export function installPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined' || typeof navigator.userAgent !== 'string') return 'other'
  const ua = navigator.userAgent
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) return 'ios'
  if (/Android/.test(ua)) return 'android'
  const safari = /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\/|OPR\//.test(ua)
  if (/Macintosh/.test(ua) && safari) return 'mac-safari'
  if (/Chrome\/|Edg\//.test(ua)) return 'desktop'
  return 'other'
}

export const INSTALL_STEPS: Record<Exclude<InstallPlatform, 'other'>, { title: string; text: string }[]> = {
  ios: [
    { title: 'Tap Share', text: 'The square with an arrow, at the bottom of Safari (top right on iPad). On the newest iPhones, tap ••• first.' },
    { title: 'Choose “Add to Home Screen”', text: 'Scroll down the list a little if you do not see it.' },
    { title: 'Tap Add', text: `${APP_NAME} appears on your home screen. Open it from there from now on.` },
  ],
  android: [
    { title: 'Tap the ⋮ menu', text: 'Top right of Chrome.' },
    { title: 'Tap “Install app”', text: 'Some phones call it “Add to Home screen”.' },
    { title: 'Tap Install', text: `${APP_NAME} appears with your other apps. Open it from there from now on.` },
  ],
  'mac-safari': [
    { title: 'Open the File menu', text: 'In the menu bar at the top of the screen.' },
    { title: 'Choose “Add to Dock…”', text: 'Needs Safari 17 or newer.' },
    { title: 'Click Add', text: `${APP_NAME} sits in your Dock and opens in its own window.` },
  ],
  desktop: [
    { title: 'Find the install button', text: 'At the right end of the address bar, or in the ⋮ menu under “Cast, save and share”.' },
    { title: `Choose “Install ${APP_NAME}”`, text: 'The browser asks you to confirm.' },
    { title: 'Click Install', text: 'It opens in its own window and gets a place in your Dock or taskbar.' },
  ],
}
