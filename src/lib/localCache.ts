/**
 * What the app keeps on this device so it opens at once: the person's key and a locked copy of the records it last
 * showed. Records are kept locked with the person's own key, never in the clear. Everything here starts with
 * `finance_tracker_`, so signing out (accounts.ts) removes it all from the device.
 *
 * Works on the web and in the phone app (which has a localStorage kept in SQLite, see env.native.ts).
 */
import { lockJson, openJson } from './vaultCrypto'

const PREFIX = 'finance_tracker_cache:'

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function cacheGet(name: string): string | null {
  try {
    return storage()?.getItem(PREFIX + name) ?? null
  } catch {
    return null
  }
}

export function cacheSet(name: string, value: string) {
  const s = storage()
  if (!s) return
  try {
    s.setItem(PREFIX + name, value)
  } catch {
    // The device is out of room: drop the copies of records (they come back from the server) and try once more.
    try {
      for (const k of Object.keys(s)) if (k.startsWith(PREFIX + 't:')) s.removeItem(k)
      s.setItem(PREFIX + name, value)
    } catch {
      // Still no room: the app simply loads from the server as before.
    }
  }
}

export function cacheRemove(name: string) {
  try {
    storage()?.removeItem(PREFIX + name)
  } catch {
    // Nothing stored.
  }
}

/** Removes everything this file keeps (the key and every copy of records), for every person. */
export function cacheClear() {
  const s = storage()
  if (!s) return
  try {
    for (const k of Object.keys(s)) if (k.startsWith(PREFIX)) s.removeItem(k)
  } catch {
    // Storage blocked: there is nothing stored to clear.
  }
}

/** A locked copy of some rows, readable only with the person's key. */
export function cacheRows(key: Uint8Array, name: string, rows: unknown[]) {
  cacheSet(name, lockJson(key, rows, `cache:${name}`))
}

export function cachedRows<T>(key: Uint8Array, name: string): T[] | null {
  const text = cacheGet(name)
  if (!text) return null
  try {
    return openJson<T[]>(key, text, `cache:${name}`)
  } catch {
    cacheRemove(name)
    return null
  }
}
