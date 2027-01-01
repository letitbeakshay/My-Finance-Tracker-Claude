import { useEffect, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, Image, KeyboardAvoidingView, Linking, Platform, Pressable, TextInput, View } from 'react-native'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react-native'
import {
  EMAIL_RE,
  checkInvite,
  friendlyAuthError,
  passwordProblem,
  redeemInvite,
  resendConfirmation,
  sendLoginCode,
  sendPasswordReset,
  signIn,
  signOut,
  signUp,
  verifyLoginCode,
} from '@shared/lib/accounts'
import { APP_NAME } from '@shared/lib/config'
import { VERSES } from '@shared/lib/scripture'
import { Button, NO_OUTLINE, Screen, Txt } from '@/components/ui'
import { FONT, useTheme } from '@/theme'
import { fill } from '@shared/lib/tones'

/** email → code (or password) to sign in; invite → signup for someone new; forgot is its own step. */
type Step = 'email' | 'code' | 'password' | 'invite' | 'signup' | 'forgot'

const WEB = 'https://faithfulportion.site/app/'
const WAIT_LIST = 'https://faithfulportion.site/#join'
const RESEND_WAIT = 60
const CARD_SHADOW = '0px 1px 3px rgba(31,45,39,0.05)'

type FieldProps = {
  label: string
  value: string
  onChangeText: (v: string) => void
  secure?: boolean
  keyboard?: 'email-address' | 'default' | 'decimal-pad' | 'number-pad'
  autoComplete?: 'email' | 'password' | 'new-password' | 'name' | 'one-time-code' | 'off'
  placeholder?: string
  autoFocus?: boolean
  big?: boolean
}

/** A V2 text field: white, 56 tall, a green ring while typing. Secure fields get a show / hide button. */
export function Field({ label, value, onChangeText, secure, keyboard, autoComplete, placeholder, autoFocus, big }: FieldProps) {
  const t = useTheme()
  const [focus, setFocus] = useState(false)
  const [show, setShow] = useState(false)
  return (
    <View style={{ gap: 8 }}>
      <Txt size={14} weight="semibold">{label}</Txt>
      <View style={{ justifyContent: 'center' }}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={secure && !show}
          keyboardType={keyboard}
          autoComplete={autoComplete}
          textContentType={autoComplete === 'one-time-code' ? 'oneTimeCode' : undefined}
          autoCapitalize={keyboard === 'email-address' || secure ? 'none' : 'sentences'}
          autoCorrect={false}
          autoFocus={autoFocus}
          placeholder={placeholder}
          placeholderTextColor={t.tertiary}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          style={[
            NO_OUTLINE,
            {
              height: 56,
              borderRadius: 18,
              paddingHorizontal: 16,
              paddingRight: secure ? 56 : 16,
              fontFamily: FONT.medium,
              fontSize: big ? 22 : 16,
              letterSpacing: big ? 6 : 0,
              textAlign: big ? 'center' : 'left',
              color: t.text,
              backgroundColor: fill('#FFFFFF'),
              borderWidth: 2,
              borderColor: focus ? t.primary : 'transparent',
              boxShadow: CARD_SHADOW,
            },
          ]}
        />
        {secure && (
          <Pressable
            onPress={() => setShow((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={show ? 'Hide password' : 'Show password'}
            style={{ position: 'absolute', right: 6, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            {show ? <EyeOff size={20} color={t.tertiary} /> : <Eye size={20} color={t.tertiary} />}
          </Pressable>
        )}
      </View>
    </View>
  )
}

/** A text button: 44 tall so it is easy to tap. */
function TextLink({ title, onPress, color, weight = 'semibold', disabled }: { title: string; onPress: () => void; color?: string; weight?: 'semibold' | 'medium'; disabled?: boolean }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
      <Txt size={14} weight={weight} color={disabled ? t.tertiary : (color ?? t.text)}>{title}</Txt>
    </Pressable>
  )
}

function Heading({ title, sub }: { title: string; sub?: ReactNode }) {
  const t = useTheme()
  return (
    <View style={{ marginBottom: 20 }}>
      <Txt size={22} weight="semibold">{title}</Txt>
      {sub ? <Txt size={15} color={t.secondary} style={{ marginTop: 6, lineHeight: 21 }}>{sub}</Txt> : null}
    </View>
  )
}

function Notice({ tone, children }: { tone: 'error' | 'ok'; children: string }) {
  const t = useTheme()
  const c = tone === 'error' ? t.danger : t.positive
  return (
    <View accessibilityRole={tone === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: tone === 'error' ? fill('#F6E4E0') : fill('#E3EFE8') }}>
      <Txt size={14} color={c} style={{ lineHeight: 20 }}>{children}</Txt>
    </View>
  )
}

/** Each step slides in a little from the side, as on the web (skipped when reduce motion is on). */
function StepIn({ fromLeft, children }: { fromLeft: boolean; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0))
  useEffect(() => {
    let live = true
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!live) return
      if (reduce) v.setValue(1)
      else Animated.timing(v, { toValue: 1, duration: 250, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: Platform.OS !== 'web' }).start()
    })
    return () => {
      live = false
    }
  }, [v])
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [fromLeft ? -8 : 8, 0] }) }] }}>
      {children}
    </Animated.View>
  )
}

/** Seconds left before another code may be sent. */
function useCountdown(sentAt: number | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (sentAt === null) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [sentAt])
  if (sentAt === null) return 0
  return Math.max(0, RESEND_WAIT - Math.floor((now - sentAt) / 1000))
}

const tidyInvite = (v: string) => v.toUpperCase().slice(0, 40)

/** Where to ask for a code. */
function NoCode() {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
      <Txt size={15} color={t.secondary}>No code yet? </Txt>
      <Pressable onPress={() => Linking.openURL(WAIT_LIST)} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
        <Txt size={15} weight="semibold">Join the wait list</Txt>
      </Pressable>
    </View>
  )
}

/** Signed in, but not let in yet (they only marked a split as paid before): asks for the invite code. */
export function InviteCodeScreen({ onDone }: { onDone: () => void }) {
  const t = useTheme()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit() {
    if (!code.trim()) return setError('Please enter your invite code.')
    setBusy(true)
    setError(null)
    try {
      await redeemInvite(code)
      onDone()
    } catch (e) {
      setError(friendlyAuthError(e as { message?: string }))
    } finally {
      setBusy(false)
    }
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen bottomSpace={false} maxWidth={460}>
        <View style={{ marginTop: 48 }}>
          <Heading title="Enter your invite code" sub={`${APP_NAME} is invite only for now.`} />
          <View style={{ gap: 16 }}>
            <Field label="Invite code" value={code} onChangeText={(v) => setCode(tidyInvite(v))} autoComplete="off" placeholder="ABCD-1234" autoFocus big />
            {error && <Notice tone="error">{error}</Notice>}
            <Button title="Continue" onPress={submit} loading={busy} />
          </View>
          <View style={{ alignItems: 'center', marginTop: 12 }}>
            <NoCode />
            <TextLink title="Sign out" weight="medium" color={t.secondary} onPress={() => signOut()} />
          </View>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}

/** Sign in with the email first: we email a code, and the password is there for anyone who prefers it. An account needs an invite code. */
export function SignInScreen() {
  const t = useTheme()
  const [step, setStep] = useState<Step>('email')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [invite, setInvite] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [noAccount, setNoAccount] = useState(false)
  const [needsConfirm, setNeedsConfirm] = useState(false)
  const [sentAt, setSentAt] = useState<number | null>(null)
  const wait = useCountdown(sentAt)

  function go(next: Step) {
    setStep(next)
    setError(null)
    setNotice(null)
    setNoAccount(false)
    setNeedsConfirm(false)
  }

  async function run(work: () => Promise<void>) {
    if (busy) return
    setError(null)
    setNotice(null)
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
    else setNotice(`We sent a new code to ${email.trim()}.`)
  }

  function submit() {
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
    if (!emailOk()) return
    if (step === 'signup') {
      const weak = passwordProblem(password)
      if (weak) return setError(weak)
      return run(async () => {
        const { signedIn } = await signUp({ email, password, name, invite })
        if (!signedIn) {
          go('email')
          setNeedsConfirm(true)
          setNotice(`We sent a confirmation link to ${email.trim()}. Open it, then come back and sign in.`)
        }
      })
    }
    return run(async () => {
      await sendPasswordReset(email)
      setNotice('If there is an account with that email, we have sent a link to choose a new password. Only the newest link works. Check your inbox and spam folder.')
    })
  }

  const resend = () =>
    run(async () => {
      await resendConfirmation(email)
      setNotice(`We sent the confirmation link to ${email.trim()} again.`)
    })

  const title = step === 'email' || step === 'invite' ? 'Continue' : step === 'signup' ? 'Create account' : step === 'forgot' ? 'Send reset link' : 'Sign in'

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen bottomSpace={false} maxWidth={460}>
        <View
          style={{
            marginTop: 16,
            marginBottom: 28,
            paddingVertical: 28,
            paddingHorizontal: 24,
            borderRadius: 32,
            overflow: 'hidden',
            boxShadow: CARD_SHADOW,
            backgroundColor: fill('#E1F0E7'),
          }}
        >
          <Image source={require('@/assets/images/icon.png')} style={{ width: 60, height: 60, borderRadius: 18, marginBottom: 20 }} accessibilityIgnoresInvertColors />
          <Txt size={32} weight="semibold" style={{ letterSpacing: -0.96 }}>{APP_NAME}</Txt>
          <Txt size={16} color={t.secondary} style={{ marginTop: 6, lineHeight: 22 }}>Manage your money wisely, with a grateful heart.</Txt>
        </View>

        <StepIn key={step} fromLeft={step === 'email'}>
          {step !== 'email' && (
            <Pressable onPress={() => go('email')} accessibilityRole="button" accessibilityLabel="Back" style={{ width: 44, height: 44, marginLeft: -10, marginBottom: 8, alignItems: 'center', justifyContent: 'center' }}>
              <ArrowLeft size={22} color={t.text} />
            </Pressable>
          )}

          {step === 'email' && <Heading title="Welcome back" sub="Enter your email. We will send you a code to sign in." />}
          {step === 'code' && <Heading title="Check your email" sub={`We sent a code to ${email.trim()}. Enter it below, or tap the link in the email.`} />}
          {step === 'password' && <Heading title="Enter your password" />}
          {step === 'invite' && <Heading title="Enter your invite code" sub={`${APP_NAME} is invite only for now. You need a code to create an account.`} />}
          {step === 'signup' && <Heading title="Create your account" sub="Start giving, saving and spending with a plan." />}
          {step === 'forgot' && <Heading title="Reset your password" sub="Enter your email and we will send you a link to choose a new one. Your records stay as they are." />}

          <View style={{ gap: 16 }}>
            {step === 'invite' && <Field label="Invite code" value={invite} onChangeText={(v) => setInvite(tidyInvite(v))} autoComplete="off" placeholder="ABCD-1234" autoFocus big />}
            {step === 'signup' && <Field label="Your name (optional)" value={name} onChangeText={setName} autoComplete="name" placeholder="e.g. Priya" />}
            {(step === 'email' || step === 'signup' || step === 'forgot') && (
              <Field label="Email" value={email} onChangeText={setEmail} keyboard="email-address" autoComplete="email" placeholder="you@example.com" />
            )}
            {step === 'password' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', height: 56, borderRadius: 18, paddingLeft: 16, paddingRight: 6, backgroundColor: fill('#FFFFFF'), boxShadow: CARD_SHADOW }}>
                <Txt size={16} weight="medium" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{email.trim()}</Txt>
                <TextLink title="Change" color={t.accentInk} onPress={() => go('email')} />
              </View>
            )}
            {step === 'code' && (
              <Field label="Code" value={code} onChangeText={(v) => setCode(v.replace(/[^\d]/g, '').slice(0, 10))} keyboard="number-pad" autoComplete="one-time-code" placeholder="123456" autoFocus big />
            )}
            {(step === 'password' || step === 'signup') && (
              <View>
                <Field
                  label={step === 'signup' ? 'Choose a password' : 'Password'}
                  value={password}
                  onChangeText={setPassword}
                  secure
                  autoComplete={step === 'signup' ? 'new-password' : 'password'}
                  placeholder={step === 'signup' ? '8+ characters, letters and numbers' : 'Your password'}
                />
                {step === 'password' && (
                  <View style={{ alignItems: 'flex-end', marginTop: 4 }}>
                    <TextLink title="Forgot password?" onPress={() => go('forgot')} />
                  </View>
                )}
              </View>
            )}

            {error && <Notice tone="error">{error}</Notice>}
            {noAccount && <Button variant="secondary" title="I have an invite code" onPress={() => go('invite')} />}
            {notice && <Notice tone="ok">{notice}</Notice>}
            {needsConfirm && (
              <View style={{ alignItems: 'flex-start' }}>
                <TextLink title="Send the confirmation email again" onPress={resend} disabled={busy} />
              </View>
            )}

            <Button title={title} onPress={submit} loading={busy} style={{ marginTop: 4 }} />
          </View>

          <View style={{ alignItems: 'center', marginTop: 12 }}>
            {step === 'code' && (
              <>
                <TextLink title="Log in with password" onPress={() => go('password')} />
                <TextLink title={wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'} weight={wait > 0 ? 'medium' : 'semibold'} disabled={busy || wait > 0} onPress={() => run(() => sendCode(false))} />
                <TextLink title="Use a different email" weight="medium" color={t.secondary} onPress={() => go('email')} />
              </>
            )}
            {step === 'password' && <TextLink title="Email me a code instead" disabled={busy} onPress={() => (wait > 0 ? go('code') : run(() => sendCode(true)))} />}
            {step === 'email' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                <Txt size={15} color={t.secondary}>New here? </Txt>
                <Pressable onPress={() => go('invite')} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
                  <Txt size={15} weight="semibold">Use your invite code</Txt>
                </Pressable>
              </View>
            )}
            {step === 'invite' && <NoCode />}
            {step === 'signup' && (
              <>
                <Txt size={13} color={t.secondary} style={{ textAlign: 'center', marginTop: 4, lineHeight: 19 }}>
                  By creating an account you agree to the Terms and the Privacy Policy. You must be at least 13.
                </Txt>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                  <Txt size={15} color={t.secondary}>Already have an account? </Txt>
                  <Pressable onPress={() => go('email')} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
                    <Txt size={15} weight="semibold">Sign in</Txt>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </StepIn>

        <Txt size={13} color={t.secondary} style={{ textAlign: 'center', marginTop: 28, lineHeight: 19, paddingHorizontal: 8 }}>
          “{VERSES.lords.text}” — {VERSES.lords.ref}
        </Txt>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 4, marginBottom: 24 }}>
          <TextLink title="Privacy" weight="medium" onPress={() => Linking.openURL(`${WEB}?page=privacy`)} />
          <TextLink title="Terms" weight="medium" onPress={() => Linking.openURL(`${WEB}?page=terms`)} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}
