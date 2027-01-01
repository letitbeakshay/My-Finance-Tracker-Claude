import { useEffect, useState } from 'react'
import { isAuthRetryableFetchError, type Session, type User } from '@supabase/supabase-js'
import { cacheClear } from './localCache'
import { supabase } from './supabaseClient'
import { DEMO_FLAVOUR, IS_DEMO, appUrl } from './env'

/** `?demo` on the dev server skips signing in and shows sample data. */
export const DEMO = IS_DEMO

export interface AuthState {
  /** True until we know whether someone is already signed in. */
  loading: boolean
  user: User | null
  /** True while the person arrived from a "reset my password" email and must choose a new password. */
  recovering: boolean
}

const DEMO_USER = { id: 'demo', email: 'demo@example.com', user_metadata: { name: DEMO_FLAVOUR === 'global' ? 'Grace' : 'Demo' } } as unknown as User

/** The session Supabase keeps on this device, read straight away (without waiting to refresh it). */
function storedSession(): Session | null {
  try {
    const key = (supabase.auth as unknown as { storageKey?: string }).storageKey
    const text = key ? globalThis.localStorage?.getItem(key) : null
    if (!text) return null
    const s = JSON.parse(text) as Session
    return s?.user?.id && s.refresh_token ? s : null
  } catch {
    return null
  }
}

/** Who is signed in, kept up to date as people sign in, out or come back from a password-reset email. */
export function useAuth(): AuthState & { clearRecovery: () => void } {
  // Someone signed in before on this device: show the app at once. Supabase refreshes the session meanwhile,
  // requests wait for that, and if it fails the person is signed out as usual.
  const [session, setSession] = useState<Session | null>(() => (DEMO ? null : storedSession()))
  const [loading, setLoading] = useState(() => !DEMO && !session)
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    if (DEMO) return
    let live = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (!live) return
      // Offline: keep the session this device has; it is refreshed once the network is back.
      if (data.session || !(error && isAuthRetryableFetchError(error))) setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      // Signed out (here or because the session ended): nothing of theirs stays on the device.
      if (event === 'SIGNED_OUT') cacheClear()
      setSession(next)
      setLoading(false)
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_OUT') setRecovering(false)
    })
    return () => {
      live = false
      sub.subscription.unsubscribe()
    }
  }, [])

  return {
    loading,
    user: DEMO ? DEMO_USER : (session?.user ?? null),
    recovering,
    clearRecovery: () => setRecovering(false),
  }
}

export { EMAIL_RE, MIN_PASSWORD, friendlyAuthError, passwordProblem } from './authText'
export { appUrl } from './env'

/** Whether an invite code (or the code in a sharing link) can still be used. The database checks it again at sign-up. */
export async function checkInvite(code: string) {
  const { data, error } = await supabase.rpc('check_invite', { p_code: code.trim() })
  if (error) throw error
  return data === true
}

/** The email a sharing link was made for, or null for an ordinary invite code. */
export async function inviteEmail(code: string) {
  const { data, error } = await supabase.rpc('invite_email', { p_code: code.trim() })
  if (error) throw error
  return (data as string | null) ?? null
}

/** For someone already signed in who has not been let in yet. Throws `{ code: 'bad_invite' }` when it does not work. */
export async function redeemInvite(code: string) {
  const { data, error } = await supabase.rpc('redeem_invite', { p_code: code.trim() })
  if (error) throw error
  if (data !== true) throw { message: 'bad invite', code: 'bad_invite' }
}

/** The app is invite only: without a good `invite` the database refuses to make the account. */
export async function signUp(input: { email: string; password: string; name?: string; invite: string }) {
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: { data: { ...(input.name?.trim() ? { name: input.name.trim() } : {}), invite_code: input.invite.trim() }, emailRedirectTo: appUrl() },
  })
  // A refused invite reaches us as a plain server error with its reason lost, so look up what was wrong with it.
  if (error && ((error.status ?? 0) >= 500 || /database error saving new user|invite_needed/i.test(error.message))) {
    const to = await inviteEmail(input.invite)
    if (to && to.toLowerCase() !== input.email.trim().toLowerCase())
      throw { message: `This invite was sent to ${to}. Use that email here, or ask for a new invite to the email you want.`, code: 'wrong_invite_email' }
    if (!(await checkInvite(input.invite))) throw { message: 'bad invite', code: 'bad_invite' }
  }
  if (error) throw error
  // A fake "user" with no identities means the email is already registered (Supabase hides that on purpose).
  if (data.user && data.user.identities?.length === 0) throw { message: 'already registered', code: 'user_already_exists' }
  return { signedIn: !!data.session }
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw error
}

/**
 * Emails a sign-in code (and a link that does the same) to someone who already has an account.
 * Throws `{ code: 'no_account' }` when there is no account with that email, so the screen can offer to create one.
 */
export async function sendLoginCode(email: string) {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false, emailRedirectTo: appUrl() },
  })
  if (!error) return
  const m = (error.message ?? '').toLowerCase()
  if (m.includes('signups not allowed') || m.includes('user not found') || error.code === 'otp_disabled' || error.code === 'user_not_found')
    throw { message: 'no account', code: 'no_account' }
  throw error
}

/** Signs in with the code from the email. */
export async function verifyLoginCode(email: string, code: string) {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.replace(/\s/g, ''), type: 'email' })
  if (error) throw error
}

/** Things remembered on this device for the person who was signed in; the next person must not inherit them. */
function forgetThisPersonOnThisDevice() {
  try {
    const keep = new Set(['finance_tracker_theme', 'finance_tracker_nav_pinned'])
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('finance_tracker_') && !keep.has(key)) localStorage.removeItem(key)
    }
  } catch {
    // Storage blocked: there is nothing stored to clear.
  }
}

export async function signOut() {
  await supabase.auth.signOut()
  forgetThisPersonOnThisDevice()
}

export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl() })
  if (error) throw error
}

/** An emailed link that carries its one-time code in the address (?token_hash=…&type=…). */
export interface EmailLink {
  tokenHash: string
  type: 'recovery' | 'signup' | 'email' | 'invite' | 'magiclink' | 'email_change'
}

const LINK_TYPES = ['recovery', 'signup', 'email', 'invite', 'magiclink', 'email_change'] as const

/** Reads an emailed link from the address, if the page was opened from one. */
export function emailLinkFromUrl(): EmailLink | null {
  if (typeof location === 'undefined') return null
  const q = new URLSearchParams(location.search)
  const tokenHash = q.get('token_hash')
  const type = q.get('type') as EmailLink['type'] | null
  if (!tokenHash || !type || !(LINK_TYPES as readonly string[]).includes(type)) return null
  return { tokenHash, type }
}

/** Removes the one-time code from the address so it is not reused or shared by accident. */
export function clearEmailLinkFromUrl() {
  try {
    const q = new URLSearchParams(location.search)
    q.delete('token_hash')
    q.delete('type')
    const rest = q.toString()
    history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : ''))
  } catch {
    // Not important if the address cannot be tidied.
  }
}

/**
 * Uses the one-time code only when the person taps Continue. Email apps (Gmail among them) open links in the
 * background to check them; doing the work on a tap means that check cannot use the code up first.
 * A recovery code fires PASSWORD_RECOVERY, which shows "Choose a new password".
 */
export async function openEmailLink(link: EmailLink) {
  const { error } = await supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: link.type })
  if (error) throw error
}

export async function changePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
}

export async function resendConfirmation(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: appUrl() } })
  if (error) throw error
}

/** Permanently deletes the signed-in person's account and every record of theirs. */
export async function deleteMyAccount() {
  const { error } = await supabase.rpc('delete_my_account')
  if (error) throw error
  await signOut()
}
