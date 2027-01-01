/**
 * Fetches the signed-in person's encryption key and encrypts older records the first time.
 *
 * The key is kept in Supabase Vault, apart from the records and itself encrypted there, and is given only to the
 * person it belongs to (and people they share with) once they are signed in. So nobody looking through the
 * database sees amounts or names, and a forgotten password never costs anyone their records. It does mean the
 * project's owner could get at a key on purpose; only a secret the user alone holds would prevent that.
 */
import { useSyncExternalStore } from 'react'
import { supabase } from './supabaseClient'
import { IS_DEMO } from './env'
import { PRIVATE_FIELDS, RAW_HEADER, getDataKey, lockRow, openFields, setDataKey } from './vaultFetch'
import { fromBase64 } from './vaultCrypto'
import { cacheGet, cacheSet, cacheClear } from './localCache'

export interface VaultState {
  /** sealing: older records are being encrypted, once per person. invite: signed in, but still needs an invite code. */
  status: 'opening' | 'sealing' | 'open' | 'error' | 'invite'
  /** 0 to 1 while sealing. */
  progress: number
}

let state: VaultState = { status: IS_DEMO ? 'open' : 'opening', progress: 0 }
const listeners = new Set<() => void>()
function set(patch: Partial<VaultState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export const useVault = () => useSyncExternalStore(subscribe, () => state, () => state)

let userId: string | null = null
let opening: Promise<void> | null = null
const closedListeners = new Set<() => void>()

/** Who the open key belongs to (null while nothing is open). */
export const vaultUser = () => (state.status === 'open' ? userId : null)

/** Runs when the key is put away (someone signed out), so screens can drop what they hold in memory. */
export function onVaultClosed(fn: () => void) {
  closedListeners.add(fn)
  return () => {
    closedListeners.delete(fn)
  }
}

const keyName = (uid: string) => `key:${uid}`
const sameBytes = (a: Uint8Array | null, b: Uint8Array) => !!a && a.length === b.length && a.every((v, i) => v === b[i])

/**
 * Opens at once with the key this device kept from last time, so the app shows without waiting for the network.
 * Safe to call while rendering: it changes nothing anyone is listening to yet. True when the key is ready.
 */
export function primeVault(uid: string) {
  if (IS_DEMO) return true
  if (userId === uid && state.status === 'open') return true
  const text = cacheGet(keyName(uid))
  if (!text) return false
  try {
    const key = fromBase64(text)
    if (key.length !== 32) return false
    userId = uid
    setDataKey(key)
    state = { status: 'open', progress: 0 }
    return true
  } catch {
    return false
  }
}

/** Gets the person's key and starts using it. Safe to call twice; the second call joins the first. */
export function openVault(uid: string) {
  if (IS_DEMO) return Promise.resolve()
  if (opening && userId === uid) return opening
  const primed = primeVault(uid)
  if (!primed) {
    setDataKey(null)
    userId = uid
    set({ status: 'opening', progress: 0 })
  }
  const run = open(uid, primed).finally(() => {
    if (opening === run) opening = null
  })
  opening = run
  return run
}

// The day the server last counted this person as using the app (it counts in UTC days).
let seenDay = ''
const today = () => new Date().toISOString().slice(0, 10)

/** Call when the app comes back to the screen: one left open since yesterday counts as used today too. */
export function countToday() {
  if (IS_DEMO || state.status !== 'open' || !seenDay || seenDay === today()) return
  const before = seenDay
  seenDay = today()
  supabase.rpc('seen_today').then(({ error }) => {
    // Offline, most likely: try again the next time it comes back.
    if (error) seenDay = before
  })
}

async function open(uid: string, primed: boolean) {
  try {
    const { data, error } = await supabase.rpc('vault_open')
    if (error?.message?.includes('invite_needed')) {
      if (userId === uid) set({ status: 'invite' })
      return
    }
    if (error) throw error
    seenDay = today()
    const { key: text, sealed } = data as { key: string; sealed: boolean }
    const key = fromBase64(text)
    if (key.length !== 32) throw new Error('Unexpected key.')
    if (!sealed) {
      if (userId === uid) set({ status: 'sealing' })
      await sealEverything(key)
    }
    if (userId !== uid) return
    if (!sameBytes(getDataKey(), key)) {
      // A different key from the one kept here: the copies made with the old one are no use.
      cacheClear()
      setDataKey(key)
    }
    cacheSet(keyName(uid), text)
    set({ status: 'open' })
  } catch (err) {
    // Opened from this device's copy: keep going (offline, or the server is slow); it is checked again next time.
    if (primed && userId === uid && state.status === 'open') return console.warn('Could not check the key with the server', err)
    console.error('Could not open the encrypted records', err)
    if (userId === uid) set({ status: 'error' })
  }
}

/** Nobody is signed in: nothing stays open in memory. */
export function closeVault() {
  if (IS_DEMO) return
  const was = userId
  userId = null
  opening = null
  setDataKey(null)
  set({ status: 'opening', progress: 0 })
  if (was) closedListeners.forEach((l) => l())
}

const raw = <T extends { setHeader: (n: string, v: string) => T }>(q: T) => q.setHeader(RAW_HEADER, '1')
const PAGE = 500

async function rawRows(table: string) {
  const all: Record<string, unknown>[] = []
  for (;;) {
    const { data, error } = await raw(supabase.from(table).select('*').order('id').range(all.length, all.length + PAGE - 1))
    if (error) throw error
    all.push(...(data as Record<string, unknown>[]))
    if (data.length < PAGE) return all
  }
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return (a ?? null) === (b ?? null)
  const ka = Object.keys(a), kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/**
 * Encrypts an existing account. Locked copies are stored next to the readable rows, read back and compared field
 * by field; only when every one matches are the readable fields emptied, in one all-or-nothing step on the
 * server. Stopping half way loses nothing: it picks up again next time.
 */
async function sealEverything(key: Uint8Array) {
  const uid = userId!
  const tables = Object.keys(PRIVATE_FIELDS)
  const isLocked = (table: string, row: Record<string, unknown>) => {
    if (typeof row.enc !== 'string') return false
    try {
      const got = openFields(key, table, row.id, row.enc)
      return PRIVATE_FIELDS[table].every((f) => same(got[f], row[f]))
    } catch {
      return false
    }
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    // All tables at once: one after another kept a new person waiting several seconds for empty lists.
    let done = 0
    await Promise.all(
      tables.map(async (table) => {
        const todo = (await rawRows(table)).filter((r) => !isLocked(table, r))
        for (let at = 0; at < todo.length; at += PAGE) {
          const { error } = await supabase.rpc('vault_store', { p_table: table, p_rows: todo.slice(at, at + PAGE).map((r) => ({ id: r.id, enc: lockRow(key, table, r) })) })
          if (error) throw error
        }
        if (userId !== uid) throw new Error('Signed out.')
        set({ progress: ++done / (tables.length * 2) })
      }),
    )
    // Read it all back from the server and compare.
    const matches = await Promise.all(tables.map(async (table) => (await rawRows(table)).every((r) => isLocked(table, r))))
    if (userId !== uid) throw new Error('Signed out.')
    const allMatch = matches.every(Boolean)
    if (!allMatch) continue
    const { data, error } = await supabase.rpc('vault_finish')
    if (error) throw error
    if (data === true) return set({ progress: 1 })
  }
  throw new Error('Your records kept changing while they were being encrypted. Please try again.')
}
