import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { isSameMonth, parseISO, format } from 'date-fns'
import { CreditCard, Landmark, Wallet, type LucideIcon } from 'lucide-react-native'
import { paymentAccountRepo } from '@shared/db/repository'
import { usePaymentAccounts } from '@shared/hooks/useLiveData'
import { formatCurrency } from '@shared/lib/currency'
import type { Expense, Income, PaymentAccount, PaymentAccountType } from '@shared/types'
import { Button, Card, Txt } from '@/components/ui'
import { Choice, ChoiceRow, Input, Sheet, confirm, errorText, fromAmount, toAmount } from '@/components/kit'
import { SoftPill } from '@/components/section'
import { useTheme } from '@/theme'

const TYPES: { value: PaymentAccountType; label: string }[] = [
  { value: 'bank_account', label: 'Bank account' },
  { value: 'debit_card', label: 'Debit card' },
  { value: 'credit_card', label: 'Credit card' },
]
const ICON_BY_TYPE: Record<PaymentAccountType, string> = { bank_account: 'i:bank', debit_card: 'i:card', credit_card: 'i:card' }
const ACCOUNT_ICONS: Record<PaymentAccountType, LucideIcon> = { bank_account: Landmark, debit_card: CreditCard, credit_card: CreditCard }

function ordinal(n: number) {
  const r = n % 100
  if (r >= 11 && r <= 13) return 'th'
  return ['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10] ?? 'th'
}

/** Cards & accounts, as on the web: what each spent and received this month, and spending not linked to a bank. */
export function AccountsPanel({ month, expenses, incomes }: { month: Date; expenses: Expense[]; incomes: Income[] }) {
  const t = useTheme()
  const accounts = usePaymentAccounts()
  const [editing, setEditing] = useState<PaymentAccount | { type: PaymentAccountType } | null>(null)

  const { summaries, unassigned } = useMemo(() => {
    const inMonth = <T extends { date: string }>(l: T[]) => l.filter((x) => isSameMonth(parseISO(x.date), month))
    const ex = inMonth(expenses)
    const inc = inMonth(incomes)
    return {
      summaries: (accounts ?? []).filter((a) => !a.archived).map((account) => ({
        account,
        spent: ex.filter((e) => e.accountId === account.id).reduce((s, e) => s + e.amount, 0),
        received: inc.filter((i) => i.accountId === account.id).reduce((s, i) => s + i.amount, 0),
      })),
      unassigned: ex.filter((e) => !e.accountId).reduce((s, e) => s + e.amount, 0),
    }
  }, [accounts, expenses, incomes, month])

  const cards = summaries.filter((s) => s.account.type === 'credit_card')
  const debit = summaries.filter((s) => s.account.type === 'debit_card')
  const banks = summaries.filter((s) => s.account.type === 'bank_account')
  const sub = (a: PaymentAccount) => [a.last4 ? `•• ${a.last4}` : a.bankName, a.type === 'credit_card' && a.dueDay ? `due ${a.dueDay}${ordinal(a.dueDay)}` : null].filter(Boolean).join(' · ') || undefined

  const group = (title: string, list: typeof summaries, first: boolean) =>
    list.length === 0 ? null : (
      <View key={title}>
        <Txt weight="semibold" size={11} color={t.tertiary} style={{ marginTop: first ? 0 : 12, marginBottom: 2 }}>{title}</Txt>
        {list.map((s) => (
          <Pressable key={s.account.id} onPress={() => setEditing(s.account)} accessibilityRole="button" accessibilityLabel={`Edit ${s.account.label}`} style={({ pressed }) => ({ paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}>
            <AccountRow
              icon={ACCOUNT_ICONS[s.account.type]}
              title={s.account.label}
              sub={sub(s.account)}
              spent={s.spent}
              received={s.received}
              usedPct={s.account.type === 'credit_card' && s.account.creditLimit ? (s.spent / s.account.creditLimit) * 100 : undefined}
            />
          </Pressable>
        ))}
      </View>
    )

  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <View>
          <Txt weight="semibold" size={16}>Cards & accounts</Txt>
          <Txt size={12} color={t.tertiary} style={{ marginBottom: 12 }}>{format(month, 'MMMM yyyy')}</Txt>
        </View>
        <SoftPill label="+ Add" onPress={() => setEditing({ type: 'credit_card' })} />
      </View>
      {summaries.length === 0 && <Txt size={14} color={t.secondary}>No cards or accounts yet. Tap Add to create one.</Txt>}
      {group('Credit cards', cards, true)}
      {group('Debit cards', debit, cards.length === 0)}
      {banks.length > 0 ? (
        group('Bank accounts', banks, cards.length + debit.length === 0)
      ) : (
        <View style={{ borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: t.border, padding: 16, marginTop: 8 }}>
          <Txt weight="semibold" size={15}>Add your bank accounts</Txt>
          <Txt size={13} color={t.tertiary} style={{ marginTop: 4, lineHeight: 19 }}>Then, when you pay by UPI, you can say which bank it came from instead of just “UPI”.</Txt>
          <Pressable onPress={() => setEditing({ type: 'bank_account' })} accessibilityRole="button" style={{ marginTop: 12, height: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: t.primary, alignSelf: 'flex-start', justifyContent: 'center' }}>
            <Txt weight="semibold" size={14} color={t.onPrimary}>Add bank account</Txt>
          </Pressable>
        </View>
      )}
      <Txt weight="semibold" size={11} color={t.tertiary} style={{ marginTop: 12, marginBottom: 2 }}>Not linked</Txt>
      <View style={{ paddingVertical: 8 }}>
        <AccountRow icon={Wallet} title="Cash & UPI" sub="No bank picked" spent={unassigned} />
      </View>
      {editing && <AccountForm key={'id' in editing ? editing.id : `new-${editing.type}`} initial={'id' in editing ? editing : undefined} defaultType={editing.type} onClose={() => setEditing(null)} />}
    </Card>
  )
}

function AccountRow({ icon: Icon, title, sub, spent, received, usedPct }: { icon: LucideIcon; title: string; sub?: string; spent: number; received?: number; usedPct?: number }) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={18} color={t.secondary} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt weight="medium" size={15} numberOfLines={1}>{title}</Txt>
        {sub ? <Txt size={12} color={t.tertiary} numberOfLines={1}>{sub}</Txt> : null}
        {usedPct != null && (
          <View style={{ height: 4, maxWidth: 160, borderRadius: 2, backgroundColor: t.surface, marginTop: 6, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, usedPct)}%`, height: '100%', backgroundColor: usedPct > 80 ? t.danger : usedPct > 50 ? t.warning : t.primary }} />
          </View>
        )}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Txt weight="semibold" size={15} style={{ fontVariant: ['tabular-nums'] }}>−{formatCurrency(spent)}</Txt>
        {received ? <Txt size={12} color={t.positive}>+{formatCurrency(received)}</Txt> : null}
      </View>
    </View>
  )
}

export function AccountForm({ initial, defaultType, onClose }: { initial?: PaymentAccount; defaultType?: PaymentAccountType; onClose: () => void }) {
  const t = useTheme()
  const [type, setType] = useState<PaymentAccountType>(initial?.type ?? defaultType ?? 'bank_account')
  const [label, setLabel] = useState(initial?.label ?? '')
  const [bankName, setBankName] = useState(initial?.bankName ?? '')
  const [last4, setLast4] = useState(initial?.last4 ?? '')
  const [rate, setRate] = useState(fromAmount(initial?.interestRate))
  const [limit, setLimit] = useState(fromAmount(initial?.creditLimit))
  const [statementDay, setStatementDay] = useState(fromAmount(initial?.statementDay))
  const [dueDay, setDueDay] = useState(fromAmount(initial?.dueDay))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const credit = type === 'credit_card'
  const day = (s: string) => {
    const n = parseInt(s, 10)
    return n >= 1 && n <= 31 ? n : undefined
  }

  async function save() {
    if (!label.trim()) return setError('Give it a name, like “SBI Savings”.')
    setBusy(true)
    setError('')
    const payload = {
      label: label.trim(),
      type,
      bankName: bankName.trim() || undefined,
      last4: last4.replace(/\D/g, '').slice(-4) || undefined,
      interestRate: credit && toAmount(rate) >= 0 ? toAmount(rate) : undefined,
      creditLimit: credit && toAmount(limit) > 0 ? toAmount(limit) : undefined,
      statementDay: credit ? day(statementDay) : undefined,
      dueDay: credit ? day(dueDay) : undefined,
      icon: ICON_BY_TYPE[type],
    }
    try {
      if (initial) await paymentAccountRepo.update(initial.id, payload)
      else await paymentAccountRepo.add(payload)
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  async function remove() {
    if (!initial) return
    if (!(await confirm('Remove this account?', 'Expenses already paid from it keep their record; it is just hidden from the list.', 'Remove'))) return
    setBusy(true)
    try {
      await paymentAccountRepo.remove(initial.id)
      onClose()
    } catch (e) {
      setError(errorText(e, 'Could not remove. Check your internet and try again.'))
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={initial ? 'Change account' : 'Add an account'}>
      <ChoiceRow>
        {TYPES.map((x) => (
          <Choice key={x.value} label={x.label} active={type === x.value} onPress={() => setType(x.value)} />
        ))}
      </ChoiceRow>
      <Input label="Name" value={label} onChangeText={setLabel} placeholder={credit ? 'e.g. HDFC Regalia' : type === 'debit_card' ? 'e.g. SBI Debit Card' : 'e.g. SBI Savings'} autoFocus={!initial} />
      <Input label="Bank (optional)" value={bankName} onChangeText={setBankName} placeholder="e.g. HDFC Bank" />
      <Input label="Last 4 digits (optional)" value={last4} onChangeText={(v) => setLast4(v.replace(/\D/g, '').slice(0, 4))} placeholder="1234" money />
      {credit && (
        <>
          <Input label="Credit limit" value={limit} onChangeText={setLimit} money placeholder="e.g. 100000" />
          <Input label="Interest on unpaid bills (% a year)" value={rate} onChangeText={setRate} money placeholder="usually 36 to 42" />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Input label="Bill date (day)" value={statementDay} onChangeText={setStatementDay} money placeholder="15" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label="Due date (day)" value={dueDay} onChangeText={setDueDay} money placeholder="5" />
            </View>
          </View>
        </>
      )}
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <Button variant="gradient" title={initial ? 'Save changes' : 'Add account'} onPress={save} loading={busy} />
      {initial && <Button variant="danger" title="Remove this account" onPress={remove} />}
    </Sheet>
  )
}
