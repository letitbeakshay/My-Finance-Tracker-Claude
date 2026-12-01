/**
 * Settings that differ between the web app (built by Vite) and the phone app (built by Expo).
 * The phone app uses env.native.ts and Expo's web build uses env.web.ts in place of this file;
 * everything else in src/lib, src/db and src/hooks is shared as-is.
 */
export const SUPABASE_URL: string | undefined = import.meta.env.VITE_SUPABASE_URL
export const SUPABASE_ANON_KEY: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY

/** `?demo` on the dev server shows sample data; it must never change the real database. */
export const IS_DEMO: boolean = !!import.meta.env.DEV && new URLSearchParams(location.search).has('demo')
/** `?demo=global` shows the neutral sample used for screenshots. */
export const DEMO_FLAVOUR: string | null = IS_DEMO ? new URLSearchParams(location.search).get('demo') : null

/** Where the signed-in session is kept. Undefined means Supabase's default (the browser's storage). */
export const AUTH_STORAGE: undefined = undefined
/** Web pages read sign-in links (password reset, email confirmation) from the address bar. */
export const DETECT_SESSION_IN_URL = true

/** Where the links in emails (confirm email, reset password) bring the person back to: this page. */
export const appUrl = (): string => `${location.origin}${location.pathname}`
