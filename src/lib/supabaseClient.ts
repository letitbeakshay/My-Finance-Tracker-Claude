import { createClient } from '@supabase/supabase-js'
import { withVault } from './vaultFetch'
import { AUTH_STORAGE, DETECT_SESSION_IN_URL, IS_DEMO, SUPABASE_ANON_KEY, SUPABASE_URL } from './env'

const url = SUPABASE_URL
const anonKey = SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error(
    'Missing the Supabase address or key. Set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env (web) or EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY in mobile/.env (phone app).',
  )
}

/** `?demo` on the dev server shows sample data; it must never change the real database. */
const demo = IS_DEMO

const demoSafeFetch: typeof fetch = (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return fetch(input, init)
  return Promise.resolve(
    new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }),
  )
}

export const supabase = createClient(url, anonKey, {
  auth: { storage: AUTH_STORAGE, autoRefreshToken: true, persistSession: true, detectSessionInUrl: DETECT_SESSION_IN_URL },
  // Private fields are locked on the way out and opened on the way in (vaultFetch.ts).
  global: { fetch: demo ? demoSafeFetch : withVault((input, init) => fetch(input, init)) },
})
