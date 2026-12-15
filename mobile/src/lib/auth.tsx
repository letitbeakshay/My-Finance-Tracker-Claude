import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { AppState, Platform } from 'react-native'
import type { User } from '@supabase/supabase-js'
import { useAuth as useSharedAuth } from '@shared/lib/accounts'
import { resetSeeding } from '@shared/db/seed'
import { supabase } from '@shared/lib/supabaseClient'
import { closeVault } from '@shared/lib/vault'

interface AuthValue {
  loading: boolean
  user: User | null
  /** The first name people gave when signing up, if any. */
  name?: string
}

const AuthContext = createContext<AuthValue>({ loading: true, user: null })

/** Signs in once for the whole app (the same sign-in code as the web app) and keeps the session fresh. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const { loading, user } = useSharedAuth()

  // Phones: refresh the session only while the app is open, as Expo's Supabase guide recommends.
  useEffect(() => {
    if (Platform.OS === 'web') return
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh()
      else supabase.auth.stopAutoRefresh()
    })
    return () => sub.remove()
  }, [])

  // Signed out: the next person on this device starts with nothing open.
  const userId = user?.id
  useEffect(() => {
    if (userId) return
    resetSeeding()
    closeVault()
  }, [userId])

  const raw = user?.user_metadata?.name
  const name = typeof raw === 'string' && raw.trim() ? raw.trim() : undefined
  return <AuthContext.Provider value={{ loading, user, name }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
