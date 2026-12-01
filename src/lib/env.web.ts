/** Expo's web build of the phone app. See env.ts. */
export const SUPABASE_URL: string | undefined = process.env.EXPO_PUBLIC_SUPABASE_URL
export const SUPABASE_ANON_KEY: string | undefined = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
/** Development preview only: `?demo` shows the same sample data as the web app's dev server. */
export const IS_DEMO: boolean = typeof __DEV__ !== 'undefined' && __DEV__ && typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo')
export const DEMO_FLAVOUR: string | null = IS_DEMO ? new URLSearchParams(location.search).get('demo') : null
export const AUTH_STORAGE: undefined = undefined
export const DETECT_SESSION_IN_URL = true

/** Links in emails (confirm email, reset password) open the web app, which finishes the step. */
export const appUrl = (): string => 'https://faithfulportion.site/app/'
