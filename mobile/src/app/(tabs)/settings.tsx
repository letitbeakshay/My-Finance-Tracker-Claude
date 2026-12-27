import { useState, type ReactNode } from 'react'
import { ActivityIndicator, Linking, Platform, Pressable, TextInput, View } from 'react-native'
import Constants from 'expo-constants'
import { router } from 'expo-router'
import { format } from 'date-fns'
import { Camera, ChevronDown, ChevronRight, CreditCard, FileText, KeyRound, LayoutGrid, Lock, LogOut, MessageSquareHeart, type LucideIcon } from 'lucide-react-native'
import { dataRepo, feedbackRepo, settingsRepo } from '@shared/db/repository'
import { ensureSeeded, resetSeeding } from '@shared/db/seed'
import { usePaymentAccounts, useSettings } from '@shared/hooks/useLiveData'
import { changePassword, deleteMyAccount, friendlyAuthError, passwordProblem, signOut } from '@shared/lib/accounts'
import { APP_NAME } from '@shared/lib/config'
import { CURRENCIES, getCurrency, setCurrency } from '@shared/lib/currency'
import { buildTree } from '@shared/lib/categoryTree'
import { INSTALL_STEPS, installPlatform } from '@shared/lib/installSteps'
import { Button, NO_OUTLINE, PageHeader, Screen, Txt } from '@/components/ui'
import { Choice, ChoiceRow, Input, Sheet, notify } from '@/components/kit'
import { Field } from '@/components/SignInScreen'
import { SharingCards } from '@/components/sections/Sharing'
import { ProfilePhoto } from '@/components/ProfilePhoto'
import { pickSquarePhoto } from '@/lib/pickPhoto'
import { exportFile } from '@/lib/exportFile'
import { useAuth } from '@/lib/auth'
import { useMonth } from '@/lib/month'
import { FONT, useTheme } from '@/theme'

const WEB = 'https://faithfulportion.site/app/'

/** Who is signed in: their photo (tap to change it), name and email. */
function Profile({ name, email }: { name?: string | null; email?: string }) {
  const t = useTheme()
  const photo = useSettings()?.photo
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function save(next: string | null) {
    setBusy(true)
    try {
      await settingsRepo.setPhoto(next)
      setOpen(false)
    } catch {
      notify('Could not save your photo', 'Check your internet and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function choose() {
    try {
      const picked = await pickSquarePhoto()
      if (picked) await save(picked)
    } catch {
      notify('Could not open that photo', 'Try another one.')
    }
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: -8, marginBottom: 28 }}>
      <Pressable onPress={() => (photo ? setOpen(true) : void choose())} disabled={busy} accessibilityRole="button" accessibilityLabel={photo ? 'Change your photo' : 'Add your photo'} style={({ pressed }) => pressed && { transform: [{ scale: 0.95 }] }}>
        <ProfilePhoto name={name || email} size={64} textSize={24} />
        <View style={{ position: 'absolute', right: -4, bottom: -4, width: 28, height: 28, borderRadius: 14, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 1px 4px rgba(31,45,39,0.18)' }}>
          {busy ? <ActivityIndicator size="small" color={t.text} /> : <Camera size={15} color={t.text} strokeWidth={1.7} />}
        </View>
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        {name ? <Txt weight="semibold" size={22} style={{ letterSpacing: -0.3 }}>{name}</Txt> : null}
        <Txt size={15} color={t.secondary}>{email}</Txt>
      </View>
      <Sheet open={open} onClose={() => setOpen(false)} title="Your photo">
        <Txt size={15} color={t.secondary}>It is encrypted like your other records.</Txt>
        <Button title="Choose another photo" onPress={() => void choose()} loading={busy} />
        <Button variant="secondary" title="Remove photo" textColor={t.danger} onPress={() => void save(null)} disabled={busy} />
      </Sheet>
    </View>
  )
}

export default function SettingsScreen() {
  const t = useTheme()
  const { user, name } = useAuth()
  const m = useMonth() // keeps the currency in step with the account
  const accounts = usePaymentAccounts()
  const [sheet, setSheet] = useState<'currency' | 'feedback' | 'password' | 'deleteAccount' | 'deleteAll' | null>(null)
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null)
  const groups = buildTree(m.categories.filter((c) => !c.archived)).length
  const accountCount = (accounts ?? []).filter((a) => !a.archived).length
  const platform = Platform.OS === 'web' ? installPlatform() : 'other'
  const install = platform === 'other' ? undefined : INSTALL_STEPS[platform]

  async function exportAs(kind: 'csv' | 'json') {
    setExporting(kind)
    try {
      const stamp = format(new Date(), 'yyyy-MM-dd')
      if (kind === 'csv') await exportFile(`expenses-${stamp}.csv`, await dataRepo.exportCSV(), 'text/csv')
      else await exportFile(`expenses-${stamp}.json`, await dataRepo.exportJSON(), 'application/json')
    } catch {
      notify('Could not export', 'Check your internet and try again.')
    } finally {
      setExporting(null)
    }
  }

  return (
    <Screen maxWidth={560}>
      <PageHeader title="Settings" onBack={() => router.navigate('/')} />

      <Profile name={name} email={user?.email} />

      <Label>Account</Label>
      <Rows>
        <Row icon={KeyRound} label="Change password" onPress={() => setSheet('password')} />
        <Row icon={FileText} label="Privacy Policy" onPress={() => Linking.openURL(`${WEB}?page=privacy`)} />
        <Row icon={FileText} label="Terms of Use" onPress={() => Linking.openURL(`${WEB}?page=terms`)} />
        <Row icon={LogOut} label="Sign out" onPress={() => signOut()} />
      </Rows>

      {/* How the records are kept */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 24, marginBottom: 28 }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#E3EFE8', alignItems: 'center', justifyContent: 'center' }}>
          <Lock size={18} color="#317352" strokeWidth={1.8} />
        </View>
        <Txt size={14} color={t.secondary} style={{ flex: 1, lineHeight: 20 }}>Your amounts, names and notes are encrypted before they are saved. Our database shows only scrambled text.</Txt>
      </View>

      <Label>Sharing</Label>
      <View style={{ marginBottom: 16 }}><SharingCards /></View>

      <Label>Your lists</Label>
      <Rows>
        <Row icon={LayoutGrid} label="Categories" value={`${groups} group${groups === 1 ? '' : 's'}`} onPress={() => router.push('/categories')} />
        <Row icon={CreditCard} label="Bank accounts & cards" value={accounts ? String(accountCount) : undefined} onPress={() => router.push('/payment-accounts')} />
      </Rows>

      <View style={{ height: 24 }} />
      <Label>App</Label>
      <Pressable onPress={() => setSheet('currency')} accessibilityRole="button" accessibilityLabel={`Currency, ${getCurrency().code}`} style={({ pressed }) => ({ minHeight: 58, borderRadius: 22, backgroundColor: t.card, boxShadow: t.shadow, paddingLeft: 18, paddingRight: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, opacity: pressed ? 0.8 : 1 })}>
        <Txt size={15} color={t.secondary}>Currency</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Txt weight="medium" size={15}>{getCurrency().symbol.trim()} {getCurrency().code}</Txt>
          <ChevronDown size={16} color={t.secondary} strokeWidth={1.7} />
        </View>
      </Pressable>
      <Rows>
        <Row icon={MessageSquareHeart} label="Send feedback" onPress={() => setSheet('feedback')} />
      </Rows>

      {install && (
        <View style={{ backgroundColor: t.card, borderRadius: 22, padding: 18, marginTop: 24, boxShadow: t.shadow }}>
          <Txt weight="semibold" size={19} style={{ letterSpacing: -0.3, marginBottom: 16 }}>Install the app</Txt>
          <View style={{ gap: 16 }}>
            {install.map((s, i) => (
              <View key={s.title} style={{ flexDirection: 'row', gap: 16 }}>
                <Txt weight="semibold" size={16} style={{ width: 16 }}>{i + 1}</Txt>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt weight="semibold" size={15}>{s.title}</Txt>
                  <Txt size={14} color={t.secondary} style={{ marginTop: 2, lineHeight: 20 }}>{s.text}</Txt>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={{ height: 28 }} />
      <Label>Data</Label>
      <View style={{ gap: 10, marginBottom: 28 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button variant="secondary" title="Export CSV" onPress={() => exportAs('csv')} loading={exporting === 'csv'} style={{ flex: 1, height: 50 }} />
          <Button variant="secondary" title="Export JSON" onPress={() => exportAs('json')} loading={exporting === 'json'} style={{ flex: 1, height: 50 }} />
        </View>
        <Button variant="secondary" title="Delete all data" onPress={() => setSheet('deleteAll')} textColor={t.danger} style={{ height: 50 }} />
        <Button variant="secondary" title="Delete my account" onPress={() => setSheet('deleteAccount')} textColor={t.danger} style={{ height: 50 }} />
      </View>
      <Txt size={13} color={t.secondary} style={{ textAlign: 'center' }}>{APP_NAME} v{(Constants.expoConfig?.version ?? '1.0').split('.').slice(0, 2).join('.')}</Txt>

      <Sheet open={sheet === 'currency'} onClose={() => setSheet(null)} title="Currency">
        <ChoiceRow>
          {CURRENCIES.map((c) => (
            <Choice
              key={c.code}
              label={`${c.symbol.trim()} ${c.name}`}
              active={getCurrency().code === c.code}
              onPress={async () => {
                try {
                  await settingsRepo.setCurrency(c.code)
                  setCurrency(c.code)
                  setSheet(null)
                } catch {
                  notify('Could not change it', 'Check your internet and try again.')
                }
              }}
            />
          ))}
        </ChoiceRow>
        <Txt size={12} color={t.tertiary}>Only the sign and number style change; amounts are not converted.</Txt>
      </Sheet>
      {sheet === 'feedback' && <FeedbackSheet onClose={() => setSheet(null)} />}
      {sheet === 'password' && <PasswordSheet onClose={() => setSheet(null)} />}
      {sheet === 'deleteAccount' && <TypeDeleteSheet kind="account" onClose={() => setSheet(null)} />}
      {sheet === 'deleteAll' && <TypeDeleteSheet kind="data" onClose={() => setSheet(null)} />}
    </Screen>
  )
}

function Label({ children }: { children: string }) {
  const t = useTheme()
  return <Txt weight="medium" size={14} color={t.secondary} style={{ marginBottom: 10 }}>{children}</Txt>
}

/** The white card that holds Settings rows. */
function Rows({ children }: { children: ReactNode }) {
  const t = useTheme()
  return <View style={{ backgroundColor: t.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 4, boxShadow: t.shadow }}>{children}</View>
}

/** A V2 Settings row: line icon, label, optional value, chevron. */
function Row({ icon: Icon, label, value, onPress }: { icon: LucideIcon; label: string; value?: string; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed ? 0.6 : 1 })}>
      <Icon size={20} color={t.text} strokeWidth={1.7} />
      <Txt weight="medium" size={16} style={{ flex: 1 }}>{label}</Txt>
      {value ? <Txt size={14} color={t.secondary}>{value}</Txt> : null}
      <ChevronRight size={18} color={t.secondary} strokeWidth={1.7} />
    </Pressable>
  )
}

function PasswordSheet({ onClose }: { onClose: () => void }) {
  const t = useTheme()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  async function save() {
    const problem = passwordProblem(pw)
    if (problem) return setError(problem)
    if (pw !== pw2) return setError('The two passwords do not match.')
    setBusy(true)
    setError('')
    try {
      await changePassword(pw)
      setDone(true)
    } catch (err) {
      setError(friendlyAuthError(err as { message?: string }))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open onClose={onClose} title={done ? 'Password changed' : 'Change password'}>
      {done ? (
        <Button title="Done" onPress={onClose} />
      ) : (
        <>
          <Field label="New password" value={pw} onChangeText={setPw} secure autoComplete="new-password" placeholder="8+ characters, letters and numbers" />
          <Field label="Type it again" value={pw2} onChangeText={setPw2} secure autoComplete="new-password" />
          {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
          <Button title="Save new password" onPress={save} loading={busy} disabled={!pw || !pw2} />
        </>
      )}
    </Sheet>
  )
}

/** "Type DELETE" before deleting the account or all data. A copy of everything is saved first, as on the web. */
function TypeDeleteSheet({ kind, onClose }: { kind: 'account' | 'data'; onClose: () => void }) {
  const t = useTheme()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run() {
    setBusy(true)
    setError('')
    try {
      const stamp = format(new Date(), 'yyyy-MM-dd-HHmm')
      await exportFile(kind === 'account' ? `my-data-before-deleting-account-${stamp}.json` : `backup-before-delete-${stamp}.json`, await dataRepo.exportJSON(), 'application/json')
      if (kind === 'account') {
        await deleteMyAccount()
      } else {
        await dataRepo.deleteAll()
        // Starting fresh: the starting categories come back, as for a brand-new account.
        resetSeeding()
        ensureSeeded().catch(() => undefined)
        onClose()
      }
    } catch {
      setError(kind === 'account' ? 'Something went wrong, so your account was not deleted. Please try again.' : 'Something went wrong, so nothing more was deleted. Your backup file was still saved.')
      setBusy(false)
    }
  }
  return (
    <Sheet open onClose={onClose} title={kind === 'account' ? 'Delete your account?' : 'Delete all data?'}>
      <Txt size={14} color={t.secondary} style={{ lineHeight: 21 }}>
        {kind === 'account'
          ? 'This permanently deletes your account and every expense, income, loan, budget, category and savings plan. It cannot be undone. A copy of your data is saved to this device first. To continue, type '
          : 'This deletes every expense, income, loan, budget, category and account. A backup file is saved first. To continue, type '}
        <Txt weight="semibold" size={14}>DELETE</Txt>.
      </Txt>
      <Input value={typed} onChangeText={setTyped} placeholder="Type DELETE" />
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button variant="secondary" title="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <Button variant="danger" title={kind === 'account' ? 'Delete my account' : 'Delete Everything'} onPress={run} loading={busy} disabled={typed.trim() !== 'DELETE'} style={{ flex: 1, backgroundColor: t.danger }} textColor="#ffffff" />
      </View>
    </Sheet>
  )
}

function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const t = useTheme()
  const [kind, setKind] = useState<'idea' | 'problem' | 'other'>('idea')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  async function send() {
    if (!message.trim()) return
    setBusy(true)
    try {
      await feedbackRepo.send(kind, message)
      setSent(true)
    } catch {
      notify('Could not send', 'Check your internet and try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open onClose={onClose} title={sent ? 'Thank you' : 'Send feedback'}>
      {sent ? (
        <>
          <Txt size={15} color={t.secondary}>We read every message.</Txt>
          <Button title="Done" onPress={onClose} />
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {([['idea', 'An idea'], ['problem', 'A problem'], ['other', 'Something else']] as const).map(([value, label]) => {
              const on = kind === value
              return (
                <Pressable key={value} onPress={() => setKind(value)} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? t.primary : t.card }}>
                  <Txt weight="medium" size={14} color={on ? t.onPrimary : t.text}>{label}</Txt>
                </Pressable>
              )
            })}
          </View>
          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            placeholder="What would you like us to know?"
            placeholderTextColor={t.tertiary}
            autoFocus
            style={[{ minHeight: 150, borderRadius: 22, backgroundColor: t.card, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 16, fontFamily: FONT.regular, fontSize: 16, color: t.text, textAlignVertical: 'top' }, NO_OUTLINE]}
          />
          <Button title="Send" onPress={send} loading={busy} disabled={!message.trim()} style={{ height: 56 }} />
        </>
      )}
    </Sheet>
  )
}
