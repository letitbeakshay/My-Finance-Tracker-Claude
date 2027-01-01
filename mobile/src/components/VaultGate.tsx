import { useEffect, useState, type ReactNode } from 'react'
import { ActivityIndicator, AppState, Pressable, View } from 'react-native'
import { ensureSeededFor, seededBefore } from '@shared/db/seed'
import { signOut } from '@shared/lib/accounts'
import { IS_DEMO } from '@shared/lib/env'
import { countToday, openVault, primeVault, useVault } from '@shared/lib/vault'
import { InviteCodeScreen } from '@/components/SignInScreen'
import { Button, Txt } from '@/components/ui'
import { useTheme } from '@/theme'

/** Shows the app once the person's encrypted records can be opened (as on the web). */
export function VaultGate({ userId, children }: { userId: string; children: ReactNode }) {
  const t = useTheme()
  // With the key this device kept, open on the first frame instead of showing a loader.
  useState(() => primeVault(userId))
  const { status, progress } = useVault()
  // An account already set up on this device opens at once; the check still runs in the background.
  const [seeded, setSeeded] = useState(() => IS_DEMO || seededBefore(userId))
  useEffect(() => {
    openVault(userId)
  }, [userId])
  useEffect(() => {
    const sub = AppState.addEventListener('change', (now) => now === 'active' && countToday())
    return () => sub.remove()
  }, [])
  // A brand-new account gets its starting categories once its records can be locked.
  useEffect(() => {
    if (IS_DEMO || status !== 'open') return
    let live = true
    ensureSeededFor(userId)
      .catch((e) => console.warn('Could not set up the account', e))
      .finally(() => live && setSeeded(true))
    return () => {
      live = false
    }
  }, [status, userId])

  if (status === 'open' && seeded) return children
  if (status === 'invite') return <InviteCodeScreen onDone={() => openVault(userId)} />
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 }}>
      {status === 'error' ? (
        <>
          <Txt weight="bold" size={20}>We could not open your data</Txt>
          <Txt size={15} color={t.secondary} style={{ textAlign: 'center', marginBottom: 8 }}>Your records are safe. Please check your internet and try again.</Txt>
          <Button title="Try again" onPress={() => openVault(userId)} style={{ alignSelf: 'stretch' }} />
          <Pressable onPress={() => signOut()} accessibilityRole="button" style={{ height: 44, justifyContent: 'center' }}>
            <Txt size={14} color={t.secondary} style={{ textDecorationLine: 'underline' }}>Sign out</Txt>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color={t.text} />
          <Txt size={15} color={t.secondary}>{status === 'sealing' ? `Encrypting your records… ${Math.round(progress * 100)}%` : 'Opening your data…'}</Txt>
        </>
      )}
    </View>
  )
}
