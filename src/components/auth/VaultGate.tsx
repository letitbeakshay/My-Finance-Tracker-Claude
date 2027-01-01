import { useEffect, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { signOut } from '../../lib/accounts'
import { countToday, openVault, primeVault, useVault } from '../../lib/vault'
import { Button } from '../ui/button'
import { InviteCodeScreen } from './AuthScreen'

/** Shows the app once the person's encrypted records can be opened. Normally that takes a moment, with nothing to do. */
export function VaultGate({ userId, children }: { userId: string; children: ReactNode }) {
  // With the key this device kept, open on the first frame instead of showing a loader.
  useState(() => primeVault(userId))
  const { status, progress } = useVault()
  useEffect(() => {
    openVault(userId)
  }, [userId])
  useEffect(() => {
    const back = () => !document.hidden && countToday()
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])

  if (status === 'open') return children
  if (status === 'invite') return <InviteCodeScreen onDone={() => openVault(userId)} />
  if (status === 'error')
    return (
      <div className="fixed inset-0 fp-page flex items-center justify-center px-6">
        <div className="w-full max-w-[420px] text-center">
          <h1 className="text-white text-[20px] font-bold">We could not open your data</h1>
          <p className="text-secondary text-[15px] mt-1 mb-5 leading-relaxed">Your records are safe. Please check your internet and try again.</p>
          <Button onClick={() => openVault(userId)}>Try again</Button>
          <button type="button" onClick={() => signOut()} className="text-secondary text-[14px] underline h-11 mt-2">Sign out</button>
        </div>
      </div>
    )
  return (
    <div className="fixed inset-0 fp-page flex flex-col items-center justify-center gap-3 text-secondary text-[15px] px-8 text-center" aria-busy="true">
      <Loader2 size={26} className="animate-spin" />
      {status === 'sealing' ? `Encrypting your records… ${Math.round(progress * 100)}%` : 'Opening your data…'}
    </div>
  )
}
