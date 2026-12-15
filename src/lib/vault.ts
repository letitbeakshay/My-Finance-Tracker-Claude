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
import { PRIVATE_FIELDS, RAW_HEADER, lockRow, openFields, setDataKey } from './vaultFetch'
import { fromBase64 } from './vaultCrypto'

export interface VaultState {
  /** sealing: older records are being encrypted, once per person. */
  status: 'opening' | 'sealing' | 'open' | 'error'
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

/** Gets the person's key and starts using it. Safe to call twice; the second call joins the first. */
export function openVault(uid: string) {
  if (IS_DEMO) return Promise.resolve()
  if (opening && userId === uid) return opening
  setDataKey(null)
  userId = uid
  set({ status: 'opening', progress: 0 })
  const run = open(uid).finally(() => {
    if (opening === run) opening = null
  })
  opening = run
  return run
}

async function open(uid: string) {
  try {
    const { data, error } = await supabase.rpc('vault_open')
    if (error) throw error
    const { key: text, sealed } = data as { key: string; sealed: boolean }
    const key = fromBase64(text)
    if (key.length !== 32) throw new Error('Unexpected key.')
    if (!sealed) {
      if (userId === uid) set({ status: 'sealing' })
      await sealEverything(key)
    }
    if (userId !== uid) return
    setDataKey(key)
    set({ status: 'open' })
  } catch (err) {
    console.error('Could not open the encrypted records', err)
    if (userId === uid) set({ status: 'error' })
  }
}

/** Nobody is signed in: nothing stays open in memory. */
export function closeVault() {
  if (IS_DEMO) return
  userId = null
  opening = null
  setDataKey(null)
  set({ status: 'opening', progress: 0 })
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
    for (const [i, table] of tables.entries()) {
      const todo = (await rawRows(table)).filter((r) => !isLocked(table, r))
      for (let at = 0; at < todo.length; at += PAGE) {
        const { error } = await supabase.rpc('vault_store', { p_table: table, p_rows: todo.slice(at, at + PAGE).map((r) => ({ id: r.id, enc: lockRow(key, table, r) })) })
        if (error) throw error
      }
      if (userId !== uid) throw new Error('Signed out.')
      set({ progress: (i + 0.5) / tables.length })
    }
    // Read it all back from the server and compare.
    let allMatch = true
    for (const table of tables) if (!(await rawRows(table)).every((r) => isLocked(table, r))) allMatch = false
    if (!allMatch) continue
    const { data, error } = await supabase.rpc('vault_finish')
    if (error) throw error
    if (data === true) return set({ progress: 1 })
  }
  throw new Error('Your records kept changing while they were being encrypted. Please try again.')
}
