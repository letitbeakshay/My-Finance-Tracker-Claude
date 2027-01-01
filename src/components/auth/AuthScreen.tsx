import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react'
import { Button } from '../ui/button'
import { Label as FieldLabel } from '@/components/ui/label'
import {
  EMAIL_RE,
  type EmailLink,
  changePassword,
  checkInvite,
  clearEmailLinkFromUrl,
  openEmailLink,
  friendlyAuthError,
  inviteEmail,
  passwordProblem,
  redeemInvite,
  resendConfirmation,
  sendLoginCode,
  sendPasswordReset,
  signIn,
  signOut,
  signUp,
  verifyLoginCode,
} from '../../lib/accounts'
import { APP_NAME } from '../../lib/config'
import { VERSES } from '../../lib/scripture'

/** email → code (or password) to sign in; invite → signup for someone new; forgot is its own step. */
type Step = 'email' | 'code' | 'password' | 'invite' | 'signup' | 'forgot'

const FIELD =
  'w-full h-14 bg-card border-0 rounded-[18px] px-4 text-white text-[16px] font-[550] placeholder:text-tertiary placeholder:font-normal outline-none shadow-[0_1px_3px_rgba(31,45,39,0.05)] focus-visible:ring-0 focus:shadow-[inset_0_0_0_2px_#317352] transition-shadow'
const LINK = 'text-white text-[14px] font-semibold h-11 px-1'
const RESEND_WAIT = 60

function Shell({ children }: { children: ReactNode }) {
  const base = import.meta.env.BASE_URL
  return (
    <div className="fixed inset-0 fp-page z-[100] overflow-y-auto">
      <div className="min-h-full flex flex-col items-center justify-center px-5 py-8">
        <div className="w-full max-w-[420px]">
          <div className="rounded-[32px] px-6 py-7 mb-7 bg-[var(--f-e1f0e7,#e1f0e7)] shadow-[0_1px_3px_rgba(31,45,39,0.05)]">
            <img
              src={`${base}icon-192.png`}
              alt=""
              width={60}
              height={60}
              className="w-[60px] h-[60px] rounded-[18px] mb-5"
            />
            <h1 className="text-white text-[32px] font-semibold leading-tight tracking-[-0.03em]">{APP_NAME}</h1>
            <p className="text-secondary text-[16px] mt-1.5">Manage your money wisely, with a grateful heart.</p>
          </div>
          {children}
          <p className="text-secondary text-[13px] text-center mt-8 leading-relaxed px-2">
            “{VERSES.lords.text}” — {VERSES.lords.ref}
          </p>
          <p className="text-[14px] text-center mt-3 flex justify-center gap-5">
            <a href={`${base}?page=privacy`} className="text-white font-medium">Privacy</a>
            <a href={`${base}?page=terms`} className="text-white font-medium">Terms</a>
          </p>
        </div>
      </div>
    </div>
  )
}

function Label({ children, htmlFor }: { children: ReactNode; htmlFor: string }) {
  return (
    <FieldLabel htmlFor={htmlFor} className="text-white text-[14px] font-semibold mb-2 block">
      {children}
    </FieldLabel>
  )
}

function Heading({ title, sub }: { title: string; sub?: ReactNode }) {
  return (
    <div className="mb-5">
      <h2 className="text-white text-[22px] font-semibold leading-tight">{title}</h2>
      {sub && <p className="text-secondary text-[15px] mt-1.5 leading-snug">{sub}</p>}
    </div>
  )
}

function Notice({ tone, children }: { tone: 'error' | 'ok'; children: ReactNode }) {
  const Icon = tone === 'error' ? AlertCircle : CheckCircle2
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className="flex items-start gap-2.5 rounded-[18px] px-4 py-3 text-[14px] leading-snug"
      style={{
        color: tone === 'error' ? 'var(--color-danger)' : 'var(--color-positive)',
        background: `color-mix(in srgb, ${tone === 'error' ? 'var(--color-danger)' : 'var(--color-positive)'} 12%, transparent)`,
      }}
    >
      <Icon size={18} className="shrink-0 mt-0.5" />
      <span>{children}</span>
    </div>
  )
}

function EmailField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label htmlFor="email">Email</Label>
      <Input
        id="email"
        type="email"
        inputMode="email"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="you@example.com"
        className={FIELD}
      />
    </div>
  )
}

function PasswordField({
  id,
  value,
  onChange,
  autoComplete,
  placeholder,
}: {
  id: string
  value: string
  onChange: (v: string) => void
  autoComplete: 'current-password' | 'new-password'
  placeholder: string
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder={placeholder}
        className={`${FIELD} pr-14`}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-1.5 top-1.5 w-11 h-11 flex items-center justify-center text-tertiary"
      >
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  )
}

function InviteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label htmlFor="invite">Invite code</Label>
      <Input
        id="invite"
        value={value}
        onChange={(e) => onChange(e.target.value.toUpperCase().slice(0, 40))}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        autoFocus
        placeholder="ABCD-1234"
        className={`${FIELD} text-[20px] tracking-[0.12em] text-center placeholder:tracking-[0.12em]`}
      />
    </div>
  )
}

/** Where to ask for a code. */
function NoCode() {
  return (
    <p className="text-secondary text-[15px] text-center mt-5">
      No code yet?{' '}
      <a href="/#join" className="text-white font-semibold inline-flex items-center h-11 px-1">
        Join the wait list
      </a>
    </p>
  )
}

/** Signed in, but not let in yet (they only marked a split as paid before): asks for the invite code. */
export function InviteCodeScreen({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!code.trim()) return setError('Please enter your invite code.')
    setBusy(true)
    setError('')
    try {
      await redeemInvite(code)
      onDone()
    } catch (err) {
      setError(friendlyAuthError(err as { message?: string }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <Heading title="Enter your invite code" sub={`${APP_NAME} is invite only for now.`} />
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <InviteField value={code} onChange={setCode} />
        {error && <Notice tone="error">{error}</Notice>}
        <Submit busy={busy}>Continue</Submit>
      </form>
      <NoCode />
      <div className="flex justify-center">
        <button type="button" onClick={() => signOut()} className="text-secondary text-[14px] font-medium h-11 px-1">Sign out</button>
      </div>
    </Shell>
  )
}

function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <Button type="submit" disabled={busy} className="fp-action mt-1">
      {busy ? (
        <>
          <Loader2 size={18} className="animate-spin" /> Please wait…
        </>
      ) : (
        children
      )}
    </Button>
  )
}

/** The email being used, with a way to change it. */
function EmailChip({ email, onChange }: { email: string; onChange: () => void }) {
  return (
    <div className="flex items-center gap-3 bg-card rounded-[18px] h-14 pl-4 pr-1.5 shadow-[0_1px_3px_rgba(31,45,39,0.05)]">
      <span className="flex-1 min-w-0 truncate text-white text-[16px] font-[550]">{email.trim()}</span>
      <button type="button" onClick={onChange} className="text-accent-ink text-[14px] font-semibold h-11 px-3 shrink-0">
        Change
      </button>
    </div>
  )
}

/**
 * An email link that is old or was already used brings the person back with an error in the address.
 * Say so in plain words, and start them on getting a new link.
 */
function linkProblemFromUrl() {
  const hash = location.hash.replace(/^#/, '')
  if (!hash.includes('error')) return null
  const params = new URLSearchParams(hash)
  const code = params.get('error_code') ?? ''
  try {
    history.replaceState(null, '', location.pathname + location.search)
  } catch {
    // Not important if the address cannot be tidied.
  }
  if (code === 'otp_expired' || /expired|invalid/i.test(params.get('error_description') ?? '')) {
    return 'That link has expired or was already used. Enter your email to get a new one.'
  }
  return 'That link did not work. Enter your email to get a new one.'
}

/** Seconds left before another code may be sent. */
function useCountdown(sentAt: number | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (sentAt === null) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [sentAt])
  if (sentAt === null) return 0
  return Math.max(0, RESEND_WAIT - Math.floor((now - sentAt) / 1000))
}

/**
 * Sign in with the email first: we email a code, and the password is there for anyone who prefers it.
 * Making an account needs an invite code. `inviteToken`: they opened a sharing invite link, which counts as one; it is
 * accepted once they are signed in. `joinCode`: they opened a link with an invite code in it. Both kinds of link open on
 * the create account page, unless the invite turns out to be used up.
 */
export function AuthScreen({ inviteToken = null, joinCode = '' }: { inviteToken?: string | null; joinCode?: string }) {
  const [linkProblem] = useState(linkProblemFromUrl)
  const [step, setStep] = useState<Step>(linkProblem ? 'forgot' : inviteToken || joinCode ? 'signup' : 'email')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [invite, setInvite] = useState(inviteToken ?? joinCode.toUpperCase())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(linkProblem ?? '')
  const [info, setInfo] = useState('')
  const [noAccount, setNoAccount] = useState(false)
  const [needsConfirm, setNeedsConfirm] = useState(false)
  const [sentAt, setSentAt] = useState<number | null>(null)
  const wait = useCountdown(sentAt)
  const reduce = useReducedMotion()

  // Only the invited email can accept a sharing link, so fill it in and say which one it is.
  const [invitedEmail, setInvitedEmail] = useState<string | null>(null)
  const [inviteGone, setInviteGone] = useState(false)
  useEffect(() => {
    if (linkProblem || !(inviteToken || joinCode)) return
    let live = true
    async function look() {
      if (inviteToken) {
        const to = await inviteEmail(inviteToken)
        if (!live) return
        if (to) {
          setInvitedEmail(to)
          setEmail((e) => e || to)
          return
        }
        setInviteGone(true)
        setInvite('')
        setStep((s) => (s === 'signup' ? 'email' : s))
        setInfo('This invite link was already used or cancelled. Sign in if you have an account, or ask for a new link.')
      } else if (!(await checkInvite(joinCode)) && live) {
        setStep((s) => (s === 'signup' ? 'invite' : s))
        setError(friendlyAuthError({ code: 'bad_invite' }))
      }
    }
    // Offline or a slow server: leave the form as it is; creating the account checks the invite again.
    look().catch(() => undefined)
    return () => {
      live = false
    }
  }, [inviteToken, joinCode, linkProblem])

  function go(next: Step) {
    setStep(next)
    setError('')
    setInfo('')
    setNoAccount(false)
    setNeedsConfirm(false)
  }

  async function run(work: () => Promise<void>) {
    if (busy) return
    setError('')
    setInfo('')
    setBusy(true)
    try {
      await work()
    } catch (err) {
      const e = err as { message?: string; code?: string }
      if (e.code === 'no_account') setNoAccount(true)
      const friendly = friendlyAuthError(e)
      setError(friendly)
      if (friendly.startsWith('Please confirm your email')) setNeedsConfirm(true)
    } finally {
      setBusy(false)
    }
  }

  const emailOk = () => {
    if (EMAIL_RE.test(email.trim())) return true
    setError('Please enter a valid email address.')
    return false
  }

  async function sendCode(thenGoToCode: boolean) {
    await sendLoginCode(email)
    setSentAt(Date.now())
    setCode('')
    if (thenGoToCode) go('code')
    else setInfo(`We sent a new code to ${email.trim()}.`)
  }

  /** Someone new: straight to the form when their sharing link is good, otherwise ask for the code first. */
  const startSignUp = () =>
    run(async () => {
      const fromLink = inviteToken ?? joinCode
      if (!fromLink || !(await checkInvite(fromLink))) return go('invite')
      setInvite(fromLink)
      go('signup')
    })

  function submit(e: FormEvent) {
    e.preventDefault()
    setNoAccount(false)
    if (step === 'invite') {
      if (!invite.trim()) return setError('Please enter your invite code.')
      return run(async () => {
        if (!(await checkInvite(invite))) throw { message: 'bad invite', code: 'bad_invite' }
        go('signup')
      })
    }
    if (step === 'email') {
      if (!emailOk()) return
      // A code sent moments ago is still good: go straight to it instead of sending another.
      if (wait > 0) return go('code')
      return run(() => sendCode(true))
    }
    if (step === 'code') {
      const clean = code.replace(/\s/g, '')
      if (!/^\d{6,10}$/.test(clean)) return setError('Enter the code from the email.')
      return run(() => verifyLoginCode(email, clean))
    }
    if (step === 'password') {
      if (!password) return setError('Please enter your password.')
      return run(() => signIn(email, password))
    }
    // On a slow connection the invited email may not be filled in yet: it is looked up below instead.
    const emailComing = step === 'signup' && !email.trim() && !!inviteToken
    if (!emailComing && !emailOk()) return
    if (step === 'signup') {
      const problem = passwordProblem(password)
      if (problem) return setError(problem)
      return run(async () => {
        const to = emailComing && inviteToken ? await inviteEmail(inviteToken) : email
        if (!to) return setError('Please enter your email address.')
        setEmail(to)
        const { signedIn } = await signUp({ email: to, password, name, invite })
        if (!signedIn) {
          // The project asks people to confirm their email first.
          go('email')
          setNeedsConfirm(true)
          setInfo(`We sent a confirmation link to ${to.trim()}. Open it, then come back and sign in.`)
        }
      })
    }
    return run(async () => {
      await sendPasswordReset(email)
      setInfo('If there is an account with that email, we have sent a link to choose a new password. Only the newest link works. Check your inbox and spam folder.')
    })
  }

  const resend = () =>
    run(async () => {
      await resendConfirmation(email)
      setInfo(`We sent the confirmation link to ${email.trim()} again.`)
    })

  const notices = (
    <>
      {error && <Notice tone="error">{error}</Notice>}
      {noAccount && (
        <Button type="button" variant="outline" onClick={startSignUp} disabled={busy} className="!bg-card">
          {invitedEmail ? 'Create my account' : 'I have an invite code'}
        </Button>
      )}
      {info && <Notice tone="ok">{info}</Notice>}
      {needsConfirm && (
        <button type="button" onClick={resend} disabled={busy} className={`${LINK} self-start`}>
          Send the confirmation email again
        </button>
      )}
    </>
  )

  return (
    <Shell>
      {inviteToken && !inviteGone && (
        <p className="mb-5 rounded-[18px] bg-accent-soft text-accent-ink px-4 py-3 text-[14px] leading-snug">
          {invitedEmail ? (
            <>
              You have been invited to share. Use <span className="font-semibold [overflow-wrap:anywhere]">{invitedEmail}</span>, the email the invite was made for, and you can accept it straight after.
            </>
          ) : (
            'You have been invited to share. Sign in or create an account with the email the invite was made for, and you can accept it straight after.'
          )}
        </p>
      )}
      <motion.div
        key={step}
        initial={reduce ? false : { opacity: 0, x: step === 'email' ? -8 : 8, filter: 'blur(3px)' }}
        animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      >
        {step !== 'email' ? (
          <button
            type="button"
            onClick={() => go('email')}
            aria-label="Back"
            className="-ml-2 mb-3 w-11 h-11 rounded-full flex items-center justify-center text-white"
          >
            <ArrowLeft size={22} />
          </button>
        ) : null}

        {step === 'email' && <Heading title={invitedEmail ? 'Sign in' : 'Welcome back'} sub="Enter your email. We will send you a code to sign in." />}
        {step === 'code' && (
          <Heading
            title="Check your email"
            sub={
              <>
                We sent a code to <span className="text-white font-semibold break-all">{email.trim()}</span>. Enter it below, or tap the link in the email.
              </>
            }
          />
        )}
        {step === 'password' && <Heading title="Enter your password" />}
        {step === 'invite' && <Heading title="Enter your invite code" sub={`${APP_NAME} is invite only for now. You need a code to create an account.`} />}
        {step === 'signup' && <Heading title="Create your account" sub="Start giving, saving and spending with a plan." />}
        {step === 'forgot' && <Heading title="Reset your password" sub="Enter your email and we will send you a link to choose a new one. Your records stay as they are." />}

        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {step === 'invite' && <InviteField value={invite} onChange={setInvite} />}
          {step === 'signup' && (
            <div>
              <Label htmlFor="name">Your name (optional)</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="e.g. Priya" className={FIELD} />
            </div>
          )}
          {(step === 'email' || step === 'signup' || step === 'forgot') && <EmailField value={email} onChange={setEmail} />}
          {step === 'password' && <EmailChip email={email} onChange={() => go('email')} />}

          {step === 'code' && (
            <div>
              <Label htmlFor="code">Code</Label>
              <Input
                id="code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, '').slice(0, 12))}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                placeholder="123456"
                className={`${FIELD} text-[22px] tracking-[0.3em] text-center placeholder:tracking-[0.3em]`}
              />
            </div>
          )}

          {(step === 'password' || step === 'signup') && (
            <div>
              <Label htmlFor="password">{step === 'signup' ? 'Choose a password' : 'Password'}</Label>
              <PasswordField
                id="password"
                value={password}
                onChange={setPassword}
                autoComplete={step === 'signup' ? 'new-password' : 'current-password'}
                placeholder={step === 'signup' ? '8+ characters, letters and numbers' : 'Your password'}
              />
              {step === 'password' && (
                <div className="flex justify-end mt-1">
                  <button type="button" onClick={() => go('forgot')} className={LINK}>
                    Forgot password?
                  </button>
                </div>
              )}
            </div>
          )}

          {notices}

          <Submit busy={busy}>
            {step === 'email' || step === 'invite' ? 'Continue' : step === 'signup' ? 'Create account' : step === 'forgot' ? 'Send reset link' : 'Sign in'}
          </Submit>
        </form>

        {step === 'code' && (
          <div className="flex flex-col items-center mt-3">
            <button type="button" onClick={() => go('password')} className={LINK}>
              Log in with password
            </button>
            <button
              type="button"
              onClick={() => run(() => sendCode(false))}
              disabled={busy || wait > 0}
              className={`${LINK} disabled:text-tertiary disabled:font-medium`}
            >
              {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
            </button>
            <button type="button" onClick={() => go('email')} className="text-secondary text-[14px] font-medium h-11 px-1">
              Use a different email
            </button>
          </div>
        )}

        {step === 'password' && (
          <div className="flex justify-center mt-3">
            <button
              type="button"
              onClick={() => {
                if (wait > 0) return go('code')
                run(() => sendCode(true))
              }}
              disabled={busy}
              className={LINK}
            >
              Email me a code instead
            </button>
          </div>
        )}

        {step === 'email' && (
          <p className="text-secondary text-[15px] text-center mt-5">
            New here?{' '}
            <button type="button" onClick={startSignUp} disabled={busy} className="text-white font-semibold h-11 px-1">
              {invitedEmail ? 'Create your account' : 'Use your invite code'}
            </button>
          </p>
        )}

        {step === 'invite' && <NoCode />}
        {step === 'signup' && (
          <>
            <p className="text-secondary text-[13px] text-center mt-4 leading-relaxed">
              By creating an account you agree to the Terms and the Privacy Policy. You must be at least 13.
            </p>
            <p className="text-secondary text-[15px] text-center mt-3">
              Already have an account?{' '}
              <button type="button" onClick={() => go('email')} className="text-white font-semibold h-11 px-1">
                Sign in
              </button>
            </p>
          </>
        )}
      </motion.div>
    </Shell>
  )
}

/** Shown after someone follows the link in a password-reset email: choose a new password. */
export function RecoveryScreen({ onDone }: { onDone: () => void }) {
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
    try {
      await changePassword(password)
      onDone()
    } catch (err) {
      setError(friendlyAuthError(err as { message?: string }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <Heading title="Choose a new password" sub="Then you will be signed in." />
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <Label htmlFor="np">New password</Label>
          <PasswordField id="np" value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 8 characters, letters and numbers" />
        </div>
        <div>
          <Label htmlFor="np2">Type it again</Label>
          <PasswordField id="np2" value={again} onChange={setAgain} autoComplete="new-password" placeholder="Repeat the password" />
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <Submit busy={busy}>Save and continue</Submit>
      </form>
    </Shell>
  )
}

/** Opened from an emailed link: one tap uses its code, then the usual screens take over. */
export function EmailLinkScreen({ link, onDone }: { link: EmailLink; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reset = link.type === 'recovery'

  async function go() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await openEmailLink(link)
      clearEmailLinkFromUrl()
      onDone()
    } catch {
      setError(reset ? 'That link has expired or was already used. Go back and ask for a new one; only the newest link works.' : 'That link has expired or was already used. Please sign in, or ask for a new link.')
      setBusy(false)
    }
  }

  return (
    <Shell>
      <Heading
        title={reset ? 'Reset your password' : link.type === 'magiclink' || link.type === 'email' ? 'Sign in' : 'Confirm your email'}
        sub={reset ? 'Tap Continue, then choose a new password. Your records stay as they are.' : 'Tap Continue to finish and sign in.'}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault()
          go()
        }}
        className="flex flex-col gap-4"
        noValidate
      >
        {error && <Notice tone="error">{error}</Notice>}
        <Submit busy={busy}>Continue</Submit>
        {error && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              clearEmailLinkFromUrl()
              onDone()
            }}
          >
            Back to sign in
          </Button>
        )}
      </form>
    </Shell>
  )
}
