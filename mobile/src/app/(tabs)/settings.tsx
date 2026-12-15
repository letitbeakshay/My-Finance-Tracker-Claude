import { useState } from 'react'
import { Linking, Pressable, View } from 'react-native'
import Constants from 'expo-constants'
import { router } from 'expo-router'
import { format } from 'date-fns'
import { LockKeyhole, ChevronDown, MessageSquareHeart } from 'lucide-react-native'
import { dataRepo, feedbackRepo, paymentAccountRepo, settingsRepo } from '@shared/db/repository'
import { ensureSeeded, resetSeeding } from '@shared/db/seed'
import { usePaymentAccounts } from '@shared/hooks/useLiveData'
import { changePassword, deleteMyAccount, friendlyAuthError, passwordProblem, signOut } from '@shared/lib/accounts'
import { APP_NAME, SUPPORT_EMAIL } from '@shared/lib/config'
import { CURRENCIES, getCurrency, setCurrency } from '@shared/lib/currency'
import type { PaymentAccount } from '@shared/types'
import { Button, Card, PageHeader, Screen, Txt } from '@/components/ui'
import { Choice, ChoiceRow, Input, Segmented, Sheet, confirm, notify } from '@/components/kit'
import { CategoryBadgeIcon } from '@/components/home'
import { Field } from '@/components/SignInScreen'
import { SharingCards } from '@/components/sections/Sharing'
import { CategoryManager } from '@/components/sections/Categories'
import { AccountForm } from '@/components/sections/Accounts'
import { exportFile } from '@/lib/exportFile'
import { useAuth } from '@/lib/auth'
import { useMonth } from '@/lib/month'
import { setScheme, useTheme } from '@/theme'

const WEB = 'https://faithfulportion.site/app/'

export default function SettingsScreen() {
  const t = useTheme()
  const { user, name } = useAuth()
  useMonth() // keeps the currency in step with the account
  const [sheet, setSheet] = useState<'currency' | 'feedback' | 'password' | 'deleteAccount' | 'deleteAll' | null>(null)
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null)
  const label = (text: string) => <Txt weight="medium" size={13} color={t.secondary} style={{ marginBottom: 10, paddingHorizontal: 4 }}>{text}</Txt>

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
    <Screen maxWidth={720}>
      <PageHeader title="Settings" onBack={() => router.navigate('/')} />

      {/* Account */}
      {label('Account')}
      <Card style={{ marginBottom: 32 }}>
        <View style={{ alignItems: 'center', paddingTop: 8 }}>
          <View style={{ width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: t.action, borderWidth: 4, borderColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.75)' }}>
            <Txt weight="medium" size={30} color={t.onPrimary}>{(name || user?.email || '?').trim()[0]?.toUpperCase()}</Txt>
          </View>
          {name ? <Txt weight="medium" size={20} style={{ marginTop: 12, letterSpacing: -0.4 }}>{name}</Txt> : null}
          <Txt size={13} color={t.tertiary}>{user?.email}</Txt>
        </View>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
          <Button variant="secondary" title="Change password" onPress={() => setSheet('password')} style={{ flex: 1 }} />
          <Button variant="secondary" title="Sign out" onPress={() => signOut()} style={{ flex: 1 }} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 4, marginTop: 16 }}>
          <LinkText label="Privacy Policy" onPress={() => Linking.openURL(`${WEB}?page=privacy`)} />
          <LinkText label="Terms of Use" onPress={() => Linking.openURL(`${WEB}?page=terms`)} />
          {SUPPORT_EMAIL ? <LinkText label="Contact us" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} /> : null}
        </View>
        <Pressable onPress={() => setSheet('deleteAccount')} accessibilityRole="button" style={{ height: 36, justifyContent: 'center', marginTop: 12 }}>
          <Txt weight="medium" size={14} color={t.danger}>Delete my account</Txt>
        </Pressable>
      </Card>

      {/* Privacy */}
      {label('Privacy')}
      <Card style={{ marginBottom: 32, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
          <LockKeyhole size={19} color={t.text} />
        </View>
        <Txt size={14} color={t.secondary} style={{ flex: 1, lineHeight: 19 }}>Your amounts, names and notes are encrypted before they are saved. Our database shows only scrambled text.</Txt>
      </Card>

      {/* Sharing */}
      {label('Sharing')}
      <View style={{ marginBottom: 16 }}><SharingCards /></View>

      <CategoryManager />
      <AccountManager />

      {/* Data */}
      {label('Data')}
      <Card style={{ marginBottom: 32, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <Txt size={14} color={t.secondary}>Currency</Txt>
          <Pressable onPress={() => setSheet('currency')} accessibilityRole="button" style={{ width: 230, height: 44, borderRadius: 14, paddingHorizontal: 14, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt size={15} numberOfLines={1} style={{ flex: 1 }}>{getCurrency().symbol.trim()} {getCurrency().name}</Txt>
            <ChevronDown size={16} color={t.tertiary} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <Txt size={14} color={t.secondary}>Theme</Txt>
          <View style={{ width: 190 }}>
            <Segmented value={t.scheme} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} onChange={setScheme} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 12, paddingTop: 4 }}>
          <Button variant="secondary" title="Export CSV" onPress={() => exportAs('csv')} loading={exporting === 'csv'} style={{ flex: 1 }} />
          <Button variant="secondary" title="Export JSON" onPress={() => exportAs('json')} loading={exporting === 'json'} style={{ flex: 1 }} />
        </View>
      </Card>

      {/* Help us improve */}
      {label('Help us improve')}
      <Card style={{ marginBottom: 32 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <MessageSquareHeart size={20} color={t.accentInk} />
          </View>
          <Txt size={14} color={t.secondary} style={{ flex: 1, lineHeight: 19 }}>Found a problem, or want something added? Tell us.</Txt>
        </View>
        <Button title="Send feedback" onPress={() => setSheet('feedback')} style={{ marginTop: 14, height: 46 }} />
      </Card>

      <Button variant="secondary" title="Delete All Data" onPress={() => setSheet('deleteAll')} style={{ marginBottom: 32 }} textColor={t.danger} />
      <Txt size={12} color={t.tertiary} style={{ textAlign: 'center' }}>{APP_NAME} · v{Constants.expoConfig?.version ?? '1.0'}</Txt>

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

function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="link">
      <Txt size={13} color={t.accentInk} style={{ textDecorationLine: 'underline' }}>{label}</Txt>
    </Pressable>
  )
}

/** The web's "Bank Accounts & Cards" list in Settings: each with Edit and Delete. */
function AccountManager() {
  const t = useTheme()
  const accounts = usePaymentAccounts()
  const [editing, setEditing] = useState<PaymentAccount | 'new' | null>(null)
  const active = (accounts ?? []).filter((a) => !a.archived)
  async function remove(a: PaymentAccount) {
    if (!(await confirm(`Delete ${a.label}?`, 'Expenses already paid from it keep their record; it is just hidden from the list.'))) return
    try {
      await paymentAccountRepo.remove(a.id)
    } catch {
      notify('Could not delete', 'Check your internet and try again.')
    }
  }
  return (
    <View style={{ marginBottom: 32 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <Txt weight="medium" size={13} color={t.secondary} style={{ paddingHorizontal: 4 }}>Bank Accounts &amp; Cards</Txt>
        <Pressable onPress={() => setEditing('new')} accessibilityRole="button" hitSlop={8}>
          <Txt weight="semibold" size={14} color={t.accentInk}>+ Add</Txt>
        </Pressable>
      </View>
      {active.length === 0 ? (
        <Txt size={14} color={t.secondary}>Add your bank accounts or credit cards to pick a specific one when logging an expense.</Txt>
      ) : (
        <View style={{ gap: 8 }}>
          {active.map((a) => (
            <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 56, paddingHorizontal: 16, borderRadius: 16, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}>
              <CategoryBadgeIcon category={{ id: a.id, name: a.label, icon: a.icon, createdAt: 0 }} color={t.secondary} size={20} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt size={15} numberOfLines={1}>{a.label}</Txt>
                {a.bankName || a.last4 ? <Txt size={12} color={t.tertiary} numberOfLines={1}>{[a.bankName, a.last4 ? `•••• ${a.last4}` : null].filter(Boolean).join(' · ')}</Txt> : null}
              </View>
              <Pressable onPress={() => setEditing(a)} accessibilityRole="button" accessibilityLabel={`Edit ${a.label}`} hitSlop={6} style={{ paddingHorizontal: 8 }}>
                <Txt weight="medium" size={13} color={t.secondary}>Edit</Txt>
              </Pressable>
              <Pressable onPress={() => remove(a)} accessibilityRole="button" accessibilityLabel={`Delete ${a.label}`} hitSlop={6} style={{ paddingHorizontal: 8 }}>
                <Txt weight="medium" size={13} color={t.danger}>Delete</Txt>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {editing && <AccountForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </View>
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
    <Sheet open onClose={onClose} title={sent ? 'Thank you' : 'Send an idea or a problem'}>
      {sent ? (
        <>
          <Txt size={15} color={t.secondary}>We read every message.</Txt>
          <Button title="Done" onPress={onClose} />
        </>
      ) : (
        <>
          <ChoiceRow>
            <Choice label="An idea" active={kind === 'idea'} onPress={() => setKind('idea')} />
            <Choice label="A problem" active={kind === 'problem'} onPress={() => setKind('problem')} />
            <Choice label="Something else" active={kind === 'other'} onPress={() => setKind('other')} />
          </ChoiceRow>
          <Input value={message} onChangeText={setMessage} multiline placeholder="Tell us what you think" autoFocus />
          <Button variant="gradient" title="Send" onPress={send} loading={busy} disabled={!message.trim()} />
        </>
      )}
    </Sheet>
  )
}
