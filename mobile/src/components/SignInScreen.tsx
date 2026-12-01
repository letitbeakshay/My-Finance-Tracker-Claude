import { useState } from 'react'
import { Image, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native'
import { EMAIL_RE, friendlyAuthError, passwordProblem, sendPasswordReset, signIn, signUp } from '@shared/lib/accounts'
import { APP_NAME } from '@shared/lib/config'
import { Button, Card, NO_OUTLINE, Screen, Txt } from '@/components/ui'
import { FONT, useTheme } from '@/theme'

type Mode = 'signin' | 'signup' | 'forgot'

export function Field({ label, value, onChangeText, secure, keyboard, autoComplete, placeholder }: { label: string; value: string; onChangeText: (v: string) => void; secure?: boolean; keyboard?: 'email-address' | 'default' | 'decimal-pad'; autoComplete?: 'email' | 'password' | 'new-password' | 'name' | 'off'; placeholder?: string }) {
  const t = useTheme()
  const [focus, setFocus] = useState(false)
  return (
    <View style={{ gap: 6 }}>
      <Txt size={13} color={t.secondary}>{label}</Txt>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secure}
        keyboardType={keyboard}
        autoComplete={autoComplete}
        autoCapitalize={keyboard === 'email-address' || secure ? 'none' : 'sentences'}
        autoCorrect={false}
        placeholder={placeholder}
        placeholderTextColor={t.tertiary}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[NO_OUTLINE, { height: 54, borderRadius: 18, paddingHorizontal: 16, fontFamily: FONT.regular, fontSize: 16, color: t.text, backgroundColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: focus ? t.accent : t.border }]}
      />
    </View>
  )
}

export function SignInScreen() {
  const t = useTheme()
  const [mode, setMode] = useState<Mode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function submit() {
    setError(null)
    setNotice(null)
    if (!EMAIL_RE.test(email.trim())) return setError('Please enter a valid email address.')
    if (mode === 'signup') {
      const weak = passwordProblem(password)
      if (weak) return setError(weak)
    }
    if (mode !== 'forgot' && !password) return setError('Please enter your password.')
    setBusy(true)
    try {
      if (mode === 'signin') await signIn(email, password)
      else if (mode === 'signup') {
        const { signedIn } = await signUp({ email, password, name })
        if (!signedIn) setNotice('Check your inbox: we sent a link to confirm your email. Then come back and sign in.')
      } else {
        await sendPasswordReset(email)
        setNotice('If there is an account with this email, a link to choose a new password is on its way.')
      }
    } catch (e) {
      setError(friendlyAuthError(e as { message?: string }))
    } finally {
      setBusy(false)
    }
  }

  const switchTo = (m: Mode) => {
    setMode(m)
    setError(null)
    setNotice(null)
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen bottomSpace={false} maxWidth={460}>
        <View style={{ alignItems: 'center', marginTop: 32, marginBottom: 28 }}>
          <Image source={require('@/assets/images/icon.png')} style={{ width: 76, height: 76, borderRadius: 22 }} accessibilityIgnoresInvertColors />
          <Txt size={28} style={{ marginTop: 16, letterSpacing: -0.6 }}>{APP_NAME}</Txt>
          <Txt size={15} color={t.secondary} style={{ marginTop: 6, textAlign: 'center' }}>
            {mode === 'signup' ? 'Create your account' : mode === 'forgot' ? 'Choose a new password' : 'Welcome back'}
          </Txt>
        </View>
        <Card style={{ marginBottom: 18 }}>
          <View style={{ gap: 14 }}>
            {mode === 'signup' && <Field label="Your first name" value={name} onChangeText={setName} autoComplete="name" placeholder="Optional" />}
            <Field label="Email" value={email} onChangeText={setEmail} keyboard="email-address" autoComplete="email" placeholder="you@example.com" />
            {mode !== 'forgot' && <Field label="Password" value={password} onChangeText={setPassword} secure autoComplete={mode === 'signup' ? 'new-password' : 'password'} placeholder={mode === 'signup' ? 'At least 8 characters' : ''} />}
            {error && <Txt size={14} color={t.danger}>{error}</Txt>}
            {notice && <Txt size={14} color={t.accentInk}>{notice}</Txt>}
            <Button variant="gradient" title={mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Sign in'} onPress={submit} loading={busy} style={{ marginTop: 4 }} />
          </View>
        </Card>
        <View style={{ alignItems: 'center', gap: 14 }}>
          {mode === 'signin' && (
            <Pressable onPress={() => switchTo('forgot')} accessibilityRole="button">
              <Txt size={14} color={t.secondary}>Forgot password?</Txt>
            </Pressable>
          )}
          <Pressable onPress={() => switchTo(mode === 'signin' ? 'signup' : 'signin')} accessibilityRole="button">
            <Txt size={15} color={t.accentInk} weight="semibold">{mode === 'signin' ? 'New here? Create an account' : 'Back to sign in'}</Txt>
          </Pressable>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}
