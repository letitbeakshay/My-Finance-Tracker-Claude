import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { Check, HeartHandshake, Users } from 'lucide-react'
import { BottomSheet } from '../ui/BottomSheet'
import { Button } from '../ui/button'
import { Switch } from '../ui/switch'
import { forgetInviteToken, inviteMeaning, putOffInvite, sharing, type InviteInfo } from '../../lib/sharing'

interface Props {
  token: string
  /** Someone who has just made their account: say what happens next here, then go on to the welcome steps. */
  isNew?: boolean
  onDone: (opened?: { id: string; name: string }) => void
}

/**
 * An invite from a partner: who it is from, what sharing means, and the terms to agree to before Accept works.
 * It is the first thing someone invited sees after making their account.
 */
export function InviteAccept({ token, isNew = false, onDone }: Props) {
  const [info, setInfo] = useState<InviteInfo | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mineToo, setMineToo] = useState(false)
  const [agree, setAgree] = useState(false)
  const [step, setStep] = useState<'ask' | 'decline' | 'accepted'>('ask')
  const base = import.meta.env.BASE_URL

  useEffect(() => {
    sharing
      .inviteInfo(token)
      .then(setInfo)
      .catch(() => setInfo(null))
  }, [token])

  function close(opened?: { id: string; name: string }) {
    forgetInviteToken()
    if (!opened) putOffInvite(token)
    onDone(opened)
  }

  async function run(what: () => Promise<void>, failed: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await what()
    } catch (e) {
      setError(e instanceof Error ? e.message : failed)
    } finally {
      setBusy(false)
    }
  }

  const accept = () =>
    run(async () => {
      if (!info || !agree) return
      await sharing.accept(token)
      if (mineToo && info.kind === 'accountability') await sharing.shareBack(info.from.id)
      if (isNew) {
        forgetInviteToken()
        setStep('accepted')
      } else close({ id: info.from.id, name: info.from.name })
    }, 'Could not accept the invite.')

  const decline = () =>
    run(async () => {
      await sharing.decline(token)
      close()
    }, 'Could not decline the invite.')

  if (info === undefined) return null
  const Icon = info?.kind === 'couple' ? Users : HeartHandshake
  const open = !!info?.for_me && info.status !== 'active'

  return (
    <BottomSheet open onClose={() => close(step === 'accepted' && info ? { id: info.from.id, name: info.from.name } : undefined)} label="Partner invite">
      {!info ? (
        <>
          <h2 className="text-white text-[20px] font-bold mb-2">This invite has expired</h2>
          <p className="text-secondary text-[15px] mb-5">It may have been cancelled. Ask for a new invite.</p>
          <Button onClick={() => close()}>OK</Button>
        </>
      ) : step === 'accepted' ? (
        <>
          <div className="w-14 h-14 rounded-full bg-accent-soft text-accent-ink flex items-center justify-center mb-4">
            <Check size={28} strokeWidth={2.6} />
          </div>
          <h2 className="text-white text-[20px] font-bold mb-2">You and {info.from.name} are partners</h2>
          <p className="text-secondary text-[15px] mb-5">You will find them under Partner. Now let us set up your own account.</p>
          <Button onClick={() => close({ id: info.from.id, name: info.from.name })}>Continue</Button>
        </>
      ) : step === 'decline' ? (
        <>
          <h2 className="text-white text-[20px] font-bold mb-2">Decline this invite?</h2>
          <p className="text-secondary text-[15px] mb-5">{info.from.name} will be told. Nothing is shared, and they can invite you again later.</p>
          {error && <p role="alert" className="text-danger text-[14px] mb-3">{error}</p>}
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setStep('ask')}>Back</Button>
            <Button onClick={decline} disabled={busy} className="bg-danger-fill! text-onfill!">{busy ? 'Declining…' : 'Decline'}</Button>
          </div>
        </>
      ) : (
        <>
          <div className="w-14 h-14 rounded-full bg-accent-soft text-accent-ink flex items-center justify-center mb-4">
            <Icon size={26} />
          </div>
          <h2 className="text-white text-[20px] font-bold mb-2">
            {info.from.name} invited you {info.kind === 'couple' ? 'to share as a couple' : 'to be their accountability partner'}
          </h2>
          <p className="text-secondary text-[15px] mb-4">{inviteMeaning(info)}</p>
          {open && info.kind === 'accountability' && (
            <label className="flex items-center gap-4 rounded-2xl bg-card px-4 py-3.5 mb-3">
              <span className="flex-1 min-w-0">
                <span className="block text-white text-[15px] font-semibold">Let {info.from.name} see mine too</span>
                <span className="block text-secondary text-[13px] leading-snug mt-0.5">Read-only. They do not see yours unless you turn this on, and you can stop any time under Partner.</span>
              </span>
              <Switch checked={mineToo} onCheckedChange={setMineToo} aria-label={`Let ${info.from.name} see my money too`} />
            </label>
          )}
          {open && (
            <div className="flex items-start gap-3.5 rounded-2xl bg-card px-4 py-3.5 mb-4">
              <button
                type="button"
                role="checkbox"
                aria-checked={agree}
                aria-labelledby="invite-terms"
                onClick={() => setAgree((v) => !v)}
                className={clsx('relative after:absolute after:-inset-3 w-[26px] h-[26px] rounded-[8px] flex items-center justify-center shrink-0 transition-colors duration-[var(--duration-quick)]', agree ? 'bg-primary text-onfill' : 'border-[1.5px] border-[var(--f-5b655f,#5b655f)]')}
              >
                {agree && <Check size={17} strokeWidth={3} />}
              </button>
              <p id="invite-terms" onClick={(e) => !(e.target instanceof HTMLAnchorElement) && setAgree((v) => !v)} className="flex-1 text-white text-[14px] leading-snug pt-0.5 cursor-pointer">
                I agree to the{' '}
                <a href={`${base}?page=terms`} target="_blank" rel="noreferrer" className="text-accent-ink underline">Terms of Use</a> and{' '}
                <a href={`${base}?page=privacy`} target="_blank" rel="noreferrer" className="text-accent-ink underline">Privacy Policy</a>, and will keep what I see private.
              </p>
            </div>
          )}
          {!info.for_me && (
            <p className="text-danger text-[14px] mb-4">
              This invite was sent to {info.invite_email}. Sign in with that email to accept it.
            </p>
          )}
          {error && <p role="alert" className="text-danger text-[14px] mb-3">{error}</p>}
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => close()}>{open ? 'Not now' : 'Close'}</Button>
            {(open || info.status === 'active') && (
              <Button onClick={accept} disabled={busy || !open || !agree}>
                {info.status === 'active' ? 'Already accepted' : busy ? 'Accepting…' : 'Accept'}
              </Button>
            )}
          </div>
          {open && (
            <button type="button" onClick={() => setStep('decline')} className="w-full h-11 mt-2 text-secondary text-[14px] font-medium">
              Decline this invite
            </button>
          )}
        </>
      )}
    </BottomSheet>
  )
}
