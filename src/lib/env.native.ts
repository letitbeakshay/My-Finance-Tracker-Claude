import AsyncStorage from '@react-native-async-storage/async-storage'

/** The phone app (Expo for iOS and Android). See env.ts. */
export const SUPABASE_URL: string | undefined = process.env.EXPO_PUBLIC_SUPABASE_URL
export const SUPABASE_ANON_KEY: string | undefined = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
export const IS_DEMO = false
export const DEMO_FLAVOUR: string | null = null
/** Phones keep the session in the app's own storage so people stay signed in. */
export const AUTH_STORAGE = AsyncStorage
export const DETECT_SESSION_IN_URL = false
