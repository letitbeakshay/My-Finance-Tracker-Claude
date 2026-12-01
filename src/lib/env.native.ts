// Gives the phone app a `localStorage` (kept in SQLite), as Expo's Supabase guide recommends. It keeps
// people signed in, and lets shared code that remembers small things (like the currency) work as on the web.
import 'expo-sqlite/localStorage/install'

/** The phone app (Expo for iOS and Android). See env.ts. */
export const SUPABASE_URL: string | undefined = process.env.EXPO_PUBLIC_SUPABASE_URL
export const SUPABASE_ANON_KEY: string | undefined = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
export const IS_DEMO = false
export const DEMO_FLAVOUR: string | null = null
export const AUTH_STORAGE: Storage = globalThis.localStorage
export const DETECT_SESSION_IN_URL = false

/** Links in emails (confirm email, reset password) open the web app, which finishes the step. */
export const appUrl = (): string => 'https://faithfulportion.site/app/'
