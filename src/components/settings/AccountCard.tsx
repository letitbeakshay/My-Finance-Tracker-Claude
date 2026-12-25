import { useState, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { format } from 'date-fns'
import { Check, ChevronRight, Eye, EyeOff, FileText, KeyRound, LogOut, type LucideIcon } from 'lucide-react'
import { Button } from '../ui/button'
import { BottomSheet } from '../ui/BottomSheet'
import { useAuth, changePassword, deleteMyAccount, friendlyAuthError, passwordProblem, signOut } from '../../lib/accounts'
import { dataRepo } from '../../db/repository'
import { downloadFile } from '../../lib/download'

const FIELD = 'w-full h-14 bg-card border border-border rounded-2xl px-4 text-white text-[16px] placeholder:text-tertiary focus:border-accent outline-none'

/** A V2 Settings row: line icon, label, and a chevron, 54px tall. A link when `href` is given. */
export function SettingsRow({ icon: Icon, label, value, href, onClick }: { icon: LucideIcon; label: string; value?: ReactNode; href?: string; onClick?: () => void }) {
  const inner = (
    <>
      <Icon size={20} strokeWidth={1.7} className="shrink-0 text-white" />
      <span className="flex-1 min-w-0 text-white text-[16px] font-[550] leading-snug">{label}</span>
      {value != null && <span className="text-secondary text-[14px] shrink-0">{value}</span>}
      <ChevronRight size={18} strokeWidth={1.7} className="shrink-0 text-secondary" />
    </>
  )
  const cls = 'w-full flex items-center gap-3.5 min-h-[54px] text-left transition-opacity duration-[var(--duration-quick)] active:opacity-60'
  return href ? (
    <a href={href} className={cls}>{inner}</a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>{inner}</button>
  )
}

/** The white card that holds Settings rows. */
export function RowCard({ children }: { children: ReactNode }) {
  return <div className="fp-glass rounded-[22px] px-[18px] py-1 flex flex-col">{children}</div>
}

/** A small muted section label above a card. */
export function SectionLabel({ children }: { children: ReactNode }) {
  return <h3 className="text-secondary text-[14px] font-medium mb-2.5">{children}</h3>
}

/** The person signed in: a green initial, their name and email. */
export function ProfileHeader() {
  const { user } = useAuth()
  const name = typeof user?.user_metadata?.name === 'string' ? user.user_metadata.name : ''
  return (
    <div className="flex items-center gap-4 mb-7">
      <span className="w-16 h-16 rounded-full bg-primary text-onfill text-[24px] font-semibold flex items-center justify-center shrink-0">
        {(name || user?.email || '?').trim()[0]?.toUpperCase()}
      </span>
      <div className="min-w-0">
        {name && <p className="text-white text-[22px] font-semibold leading-tight tracking-[-0.015em] [overflow-wrap:anywhere]">{name}</p>}
        <p className="text-secondary text-[15px] [overflow-wrap:anywhere]">{user?.email}</p>
      </div>
    </div>
  )
}

/** Settings › Account: change password, the legal pages, and sign out. */
export function AccountCard({ onSignedOut }: { onSignedOut: () => void }) {
  const [pwOpen, setPwOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwDone, setPwDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const base = import.meta.env.BASE_URL

  function closePw() {
    setPwOpen(false)
    setPw('')
    setPw2('')
    setPwError('')
    setPwDone(false)
  }

  async function savePw() {
    const problem = passwordProblem(pw)
    if (problem) return setPwError(problem)
    if (pw !== pw2) return setPwError('The two passwords do not match.')
    setBusy(true)
    setPwError('')
    try {
      await changePassword(pw)
      setPwDone(true)
    } catch (err) {
      setPwError(friendlyAuthError(err as { message?: string }))
    } finally {
      setBusy(false)
    }
  }

  async function handleSignOut() {
    onSignedOut()
    await signOut()
  }

  return (
    <div className="mb-6">
      <SectionLabel>Account</SectionLabel>
      <RowCard>
        <SettingsRow icon={KeyRound} label="Change password" onClick={() => setPwOpen(true)} />
        <SettingsRow icon={FileText} label="Privacy Policy" href={`${base}?page=privacy`} />
        <SettingsRow icon={FileText} label="Terms of Use" href={`${base}?page=terms`} />
        <SettingsRow icon={LogOut} label="Sign out" onClick={handleSignOut} />
      </RowCard>

      <BottomSheet open={pwOpen} onClose={closePw} label="Change password">
        {pwDone ? (
          <>
            <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center text-onfill mb-4">
              <Check size={28} strokeWidth={2.6} />
            </div>
            <h2 className="text-white text-[22px] font-semibold mb-5">Password changed</h2>
            <Button onClick={closePw}>Done</Button>
          </>
        ) : (
          <>
            <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em] mb-4">Change password</h2>
            <div className="flex flex-col gap-3 mb-4">
              <div className="relative">
                <Input
                  type={showPw ? 'text' : 'password'}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  autoComplete="new-password"
                  placeholder="New password (8+ characters, letters and numbers)"
                  className={`${FIELD} pr-14`}
                />
                <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1.5 w-11 h-11 flex items-center justify-center text-tertiary">
                  {showPw ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              <Input type={showPw ? 'text' : 'password'} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" placeholder="Type it again" className={FIELD} />
            </div>
            {pwError && <p className="text-danger text-[14px] mb-3">{pwError}</p>}
            <Button onClick={savePw} disabled={busy || !pw || !pw2}>
              Save new password
            </Button>
          </>
        )}
      </BottomSheet>
    </div>
  )
}

/** Settings › Data: delete the account, after typing DELETE. A copy of the data is downloaded first. */
export function DeleteAccountButton({ onSignedOut, className }: { onSignedOut: () => void; className?: string }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function close() {
    setOpen(false)
    setTyped('')
    setError('')
  }

  async function handleDelete() {
    setBusy(true)
    setError('')
    try {
      // A copy of everything is saved to this device first, so nothing is lost by accident.
      const json = await dataRepo.exportJSON()
      downloadFile(json, `my-data-before-deleting-account-${format(new Date(), 'yyyy-MM-dd')}.json`, 'application/json')
      await deleteMyAccount()
      onSignedOut()
    } catch {
      setError('Something went wrong, so your account was not deleted. Please try again.')
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        Delete my account
      </button>
      <BottomSheet open={open} onClose={close} label="Delete your account">
        <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em] mb-2">Delete your account?</h2>
        <p className="text-secondary text-[14px] mb-4 leading-relaxed">
          This permanently deletes your account and every expense, income, loan, budget, category and savings plan. It cannot be undone. A copy of your data is saved to this device first. To continue, type{' '}
          <span className="text-white font-semibold">DELETE</span>.
        </p>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type DELETE" autoCapitalize="characters" className={`${FIELD} mb-4`} />
        {error && <p className="text-danger text-[14px] mb-3">{error}</p>}
        <div className="flex gap-3">
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button onClick={handleDelete} disabled={busy || typed.trim() !== 'DELETE'} className="bg-danger! text-onfill!">
            Delete my account
          </Button>
        </div>
      </BottomSheet>
    </>
  )
}
