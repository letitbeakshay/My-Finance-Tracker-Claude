import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import clsx from 'clsx'
import { Activity, BarChart3, Clock, Link2, Loader2, LogOut, MessageSquare, Ticket, Users, type LucideIcon } from 'lucide-react'
import { Button } from '../components/ui/button'
import { friendlyAuthError, passwordProblem } from '../lib/authText'
import { api, auth, type Me } from './api'
import { FIELD, Field, Problem } from './parts'
import { ActivityPage, CodesPage, FeedbackPage, LinksPage, OverviewPage, UsersPage, WaitlistPage } from './pages'

const PAGES: { id: string; label: string; icon: LucideIcon; page: () => ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: BarChart3, page: () => <OverviewPage /> },
  { id: 'users', label: 'Users', icon: Users, page: () => <UsersPage /> },
  { id: 'feedback', label: 'Feedback', icon: MessageSquare, page: () => <FeedbackPage /> },
  { id: 'codes', label: 'Invite codes', icon: Ticket, page: () => <CodesPage /> },
  { id: 'links', label: 'Affiliate links', icon: Link2, page: () => <LinksPage /> },
  { id: 'waitlist', label: 'Wait list', icon: Clock, page: () => <WaitlistPage /> },
  { id: 'activity', label: 'Activity', icon: Activity, page: () => <ActivityPage /> },
]

const pageFromUrl = () => {
  const id = location.hash.slice(1)
  // Users used to be called People: old links still open it.
  return PAGES.find((p) => p.id === (id === 'people' ? 'users' : id)) ?? PAGES[0]
}

export function AdminApp() {
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  const [error, setError] = useState('')

  async function check() {
    setError('')
    try {
      const { data } = await auth.auth.getSession()
      setMe(data.session ? await api.me() : null)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  useEffect(() => {
    void check()
  }, [])

  if (error) return <Middle><Problem retry={check}>{error}</Problem></Middle>
  if (me === undefined) return <Middle><Loader2 className="animate-spin mx-auto text-secondary" /></Middle>
  if (!me) return <SignIn onDone={check} />
  if (!me.admin)
    return (
      <Middle>
        <h1 className="text-white text-[22px] font-semibold mb-1.5">This account is not an admin</h1>
        <p className="text-secondary text-[15px] mb-5 break-words">You are signed in as {me.email}.</p>
        <Button onClick={() => leave()}>Use another account</Button>
      </Middle>
    )
  if (me.must_change) return <NewPassword onDone={check} />
  return <Panel email={me.email} />
}

/** Signs out here only; the app on this device stays as it is. */
async function leave() {
  await auth.auth.signOut({ scope: 'local' })
  location.reload()
}

const Middle = ({ children }: { children: ReactNode }) => (
  <main className="min-h-dvh fp-page flex items-center justify-center px-5 py-8">
    <div className="w-full max-w-[400px]">{children}</div>
  </main>
)

function SignIn({ onDone }: { onDone: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setInfo('')
    try {
      await work()
    } catch (e) {
      setError(friendlyAuthError(e as { message?: string }))
    } finally {
      setBusy(false)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) return setError('Enter your email and password.')
    void run(async () => {
      const { error } = await auth.auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
      await onDone()
    })
  }
  const forgot = () => {
    if (!email.trim()) return setError('Enter your email first.')
    void run(async () => {
      const { error } = await auth.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/app/` })
      if (error) throw error
      setInfo('If there is an account with that email, we sent a link to choose a new password. Then come back here and sign in.')
    })
  }

  return (
    <Middle>
      <h1 className="text-white text-[26px] font-semibold tracking-[-0.02em] mb-5">Admin sign in</h1>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="Email">
          <input type="email" inputMode="email" autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
        </Field>
        <Field label="Password">
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD} />
        </Field>
        {error && <Problem>{error}</Problem>}
        {info && <p role="status" className="rounded-[18px] bg-savings-soft text-savings px-4 py-3 text-[14px]">{info}</p>}
        <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Sign in'}</Button>
        <button type="button" onClick={forgot} disabled={busy} className="text-white text-[14px] font-semibold h-11">Forgot password?</button>
      </form>
    </Middle>
  )
}

function NewPassword({ onDone }: { onDone: () => Promise<void> }) {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const problem = passwordProblem(password)
    if (problem) return setError(problem)
    if (password !== again) return setError('The two passwords do not match.')
    setBusy(true)
    setError('')
    const { error } = await auth.auth.updateUser({ password })
    if (error) setError(error.code === 'same_password' ? 'Choose a password that is different from the one you were given.' : friendlyAuthError(error))
    else await onDone()
    setBusy(false)
  }
  return (
    <Middle>
      <h1 className="text-white text-[26px] font-semibold tracking-[-0.02em]">Choose your own password</h1>
      <p className="text-secondary text-[15px] mt-1.5 mb-5">The one you were given works only once. Pick a new one to continue.</p>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="New password" hint="8 or more characters, with letters and numbers">
          <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD} />
        </Field>
        <Field label="Type it again">
          <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={FIELD} />
        </Field>
        {error && <Problem>{error}</Problem>}
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save and continue'}</Button>
        <button type="button" onClick={() => leave()} className="text-secondary text-[14px] font-medium h-11">Sign out</button>
      </form>
    </Middle>
  )
}

function Panel({ email }: { email: string }) {
  const [page, setPage] = useState(pageFromUrl)
  // On a phone the tabs scroll sideways: keep the chosen one in view.
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    const tab = nav.current?.querySelector<HTMLElement>('[aria-current]')
    if (tab && nav.current) nav.current.scrollTo({ left: tab.offsetLeft - (nav.current.clientWidth - tab.offsetWidth) / 2 })
  }, [page])
  useEffect(() => {
    const onHash = () => {
      setPage(pageFromUrl())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <div className="min-h-dvh fp-page md:grid md:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="md:sticky md:top-0 md:h-dvh md:flex md:flex-col md:py-7 md:px-4 md:border-r border-border max-md:sticky max-md:top-0 max-md:z-20 bg-bg pt-[env(safe-area-inset-top)]">
        <div className="flex items-center justify-between px-5 md:px-3 pt-4 md:pt-0 pb-2 md:pb-6">
          <p className="text-white text-[17px] font-semibold leading-tight">Faithful Portion<span className="block text-secondary text-[13px] font-medium">Admin</span></p>
          <button type="button" onClick={() => leave()} aria-label="Sign out" className="md:hidden w-11 h-11 rounded-full bg-card flex items-center justify-center text-white"><LogOut size={18} /></button>
        </div>
        <nav ref={nav} aria-label="Admin pages" className="relative flex md:flex-col gap-1.5 overflow-x-auto [scrollbar-width:none] px-5 md:px-0 py-2 md:py-0">
          {PAGES.map((p) => {
            const on = p.id === page.id
            return (
              <a
                key={p.id}
                href={`#${p.id}`}
                aria-current={on ? 'page' : undefined}
                className={clsx(
                  'h-11 px-4 rounded-full flex items-center gap-2.5 text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-[var(--duration-quick)]',
                  on ? 'bg-primary text-onfill' : 'bg-card md:bg-transparent text-white md:hover:bg-surface',
                )}
              >
                <p.icon size={18} strokeWidth={1.8} /> {p.label}
              </a>
            )
          })}
        </nav>
        <div className="hidden md:block mt-auto px-3">
          <p className="text-secondary text-[13px] truncate" title={email}>{email}</p>
          <button type="button" onClick={() => leave()} className="text-white text-[14px] font-semibold h-11 inline-flex items-center gap-2"><LogOut size={16} /> Sign out</button>
        </div>
      </aside>
      <main className="px-5 md:px-10 pt-4 md:pt-8 pb-16 w-full max-w-[1080px] min-w-0">{page.page()}</main>
    </div>
  )
}
