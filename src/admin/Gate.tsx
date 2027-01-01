import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '../components/ui/button'
import { friendlyAuthError, passwordProblem } from '../lib/authText'
import { api, auth, keepSignedIn, setKeepSignedIn, type Me } from './api'
import { FIELD, Field, Problem } from './parts'

/** Shows its content to signed-in admins only. One sign-in covers the admin panel and the product board. */
export function Gate({ title, children }: { title: string; children: (me: Me) => ReactNode }) {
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
  if (!me) return <SignIn title={title} onDone={check} />
  if (!me.admin)
    return (
      <Middle>
        <h1 className="text-white text-[22px] font-semibold mb-1.5">This account is not an admin</h1>
        <p className="text-secondary text-[15px] mb-5 break-words">You are signed in as {me.email}.</p>
        <Button onClick={() => leave()}>Use another account</Button>
      </Middle>
    )
  if (me.must_change) return <NewPassword onDone={check} />
  return <>{children(me)}</>
}

/** Signs out here only; the app on this device stays as it is. */
export async function leave() {
  await auth.auth.signOut({ scope: 'local' })
  location.reload()
}

const Middle = ({ children }: { children: ReactNode }) => (
  <main className="min-h-dvh fp-page flex items-center justify-center px-5 py-8">
    <div className="w-full max-w-[400px]">{children}</div>
  </main>
)

function SignIn({ title, onDone }: { title: string; onDone: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [keep, setKeep] = useState(keepSignedIn)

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
      setKeepSignedIn(keep)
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
      <h1 className="text-white text-[26px] font-semibold tracking-[-0.02em] mb-5">{title}</h1>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="Email">
          <input type="email" inputMode="email" autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
        </Field>
        <Field label="Password">
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD} />
        </Field>
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary cursor-pointer" />
          <span className="text-white text-[14px] font-semibold leading-snug">
            Keep me signed in for 365 days
            <span className="block text-secondary text-[13px] font-normal mt-0.5">{keep ? 'Turn this off on a computer you share.' : 'You are signed out when you close this tab.'}</span>
          </span>
        </label>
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

