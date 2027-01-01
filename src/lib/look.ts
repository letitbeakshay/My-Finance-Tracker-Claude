import { useEffect, useSyncExternalStore } from 'react'
import { DEMO } from './accounts'
import { supabase } from './supabaseClient'

/**
 * Light or Dark, picked in Settings. The choice is kept on the account, so it is there after signing in again or on
 * another device, and also on this device, so the app opens in the right colours before it has asked the server.
 */
export type Look = 'light' | 'dark'

const KEY = 'fp_look'
/** Whose choice has not reached the account yet (they were offline when they picked it). */
const UNSAVED = 'fp_look_unsaved'
const listeners = new Set<(next: Look) => void>()

function stored(key: string) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}
function store(key: string, value: string | null) {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key)
    else globalThis.localStorage?.setItem(key, value)
  } catch {
    /* private mode: the account still remembers it */
  }
}

let look: Look = stored(KEY) === 'dark' ? 'dark' : 'light'
export const readLook = () => look

/** Called with the new look each time it changes. */
export function onLook(fn: (next: Look) => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

function show(next: Look) {
  if (next === look) return
  look = next
  store(KEY, next)
  listeners.forEach((fn) => fn(next))
}

async function save(userId: string, next: Look) {
  store(UNSAVED, userId)
  const { error } = await supabase.auth.updateUser({ data: { look: next } })
  if (!error && look === next) store(UNSAVED, null)
}

export function setLook(next: Look, userId?: string) {
  show(next)
  if (!DEMO && userId) void save(userId, next).catch(() => undefined)
}

export const useLook = () => useSyncExternalStore((fn) => onLook(fn), readLook, readLook)

/** The parts of the signed-in person this needs (the two apps have their own copy of the sign-in library). */
interface Person {
  id: string
  user_metadata?: Record<string, unknown>
}
const lookOf = (user: Person): Look => (user.user_metadata?.look === 'dark' ? 'dark' : 'light')

/** Puts the signed-in person's own choice on the screen, and sends up a choice that could not be saved before. */
export function useAccountLook(user: Person | null) {
  const id = user?.id
  const mine = user ? lookOf(user) : null
  useEffect(() => {
    if (DEMO || !id || !mine) return
    if (stored(UNSAVED) === id) void save(id, look).catch(() => undefined)
    else show(mine)
  }, [id, mine])
  useEffect(() => {
    if (DEMO || !id) return
    // It may have been changed on another device since this one last asked.
    supabase.auth.getUser().then(
      ({ data }) => {
        if (data.user?.id === id && stored(UNSAVED) !== id) show(lookOf(data.user))
      },
      () => undefined,
    )
  }, [id])
}
