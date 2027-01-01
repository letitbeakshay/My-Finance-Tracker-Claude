// Wording and checks for signing in, shared by the app and the admin panel.

/** Turns the technical sign-in errors into something a person can act on. */
export function friendlyAuthError(error: { message?: string; status?: number; code?: string } | null | undefined) {
  const m = (error?.message ?? '').toLowerCase()
  const code = error?.code ?? ''
  if (error?.status === 429 || m.includes('rate limit') || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit')
    return 'Too many tries. Please wait a few minutes and try again.'
  if (code === 'wrong_invite_email') return error?.message ?? ''
  if (code === 'bad_invite') return 'That invite code is not right, or has already been used. If someone invited you to share, use the email they invited.'
  if (code === 'no_account') return 'There is no account with this email yet.'
  if (code === 'otp_expired' || m.includes('token has expired') || m.includes('otp has expired') || m.includes('invalid otp'))
    return 'That code is not right or has expired. Check the newest email, or send a new code.'
  if (m.includes('invalid login') || code === 'invalid_credentials') return 'That email or password is not right.'
  if (m.includes('already registered') || m.includes('already been registered') || code === 'user_already_exists' || code === 'email_exists')
    return 'There is already an account with this email. Try signing in instead.'
  if (m.includes('email not confirmed') || code === 'email_not_confirmed') return 'Please confirm your email first. Check your inbox for the link.'
  if (m.includes('password') && (m.includes('weak') || m.includes('at least') || code === 'weak_password'))
    return 'Choose a stronger password: at least 8 characters, with letters and numbers.'
  if (m.includes('valid email') || m.includes('invalid email') || code === 'email_address_invalid') return 'Please enter a valid email address.'
  if (m.includes('signups not allowed') || code === 'signup_disabled') return 'New sign-ups are paused right now. Please try again later.'
  if (m.includes('failed to fetch') || m.includes('network')) return 'Could not reach the server. Check your internet and try again.'
  return 'Something went wrong. Please try again.'
}

export const MIN_PASSWORD = 8

/** Returns a message when the password is too weak, otherwise null. */
export function passwordProblem(password: string) {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return 'Include both letters and numbers.'
  return null
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
