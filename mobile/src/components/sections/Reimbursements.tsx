import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { format, parseISO } from 'date-fns'
import { Receipt } from 'lucide-react-native'
import { expenseRepo } from '@shared/db/repository'
import { usePaymentAccounts } from '@shared/hooks/useLiveData'
import { categoryPath } from '@shared/lib/categoryTree'
import { formatCurrency } from '@shared/lib/currency'
import { pendingReimbursements, reimbursableIds } from '@shared/lib/reimbursement'
import type { Category, Expense, PaymentAccount } from '@shared/types'
import { Button, Card, Txt } from '@/components/ui'
import { Choice, ChoiceRow, Input, Sheet, errorText, toAmount } from '@/components/kit'
import { FONT, useTheme } from '@/theme'

/** Expenses you paid for someone else and are waiting to get back (the web's "Awaiting reimbursement"). */
export function ReimbursementsSection({ expenses, categories }: { expenses: Expense[]; categories: Category[] }) {
  const t = useTheme()
  const accounts = usePaymentAccounts()
  const [receiving, setReceiving] = useState<Expense | null>(null)
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const ids = useMemo(() => reimbursableIds(categories), [categories])
  const pending = useMemo(() => pendingReimbursements(expenses, ids).sort((a, b) => (a.date < b.date ? 1 : -1)), [expenses, ids])
  const total = pending.reduce((s, e) => s + e.amount, 0)

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Receipt size={18} color={t.accentInk} />
        <Txt weight="bold" size={17}>Awaiting reimbursement</Txt>
      </View>
      <Txt size={12} color={t.tertiary} style={{ marginBottom: 16 }}>Not counted in your own spending</Txt>
      {ids.size === 0 ? (
        <Txt size={14} color={t.secondary} style={{ lineHeight: 21 }}>Mark a category as reimbursable (like work travel) in Categories, and what you spend there shows up here until you are paid back.</Txt>
      ) : pending.length === 0 ? (
        <Txt weight="medium" size={14} color={t.positive}>Nothing pending. All paid back.</Txt>
      ) : (
        <>
          <Txt weight="medium" size={28} style={{ marginBottom: 16, fontFamily: FONT.mono, letterSpacing: -1.1 }}>
            {formatCurrency(total)}
            <Txt weight="medium" size={14} color={t.tertiary} style={{ letterSpacing: 0 }}> · {pending.length} {pending.length === 1 ? 'expense' : 'expenses'}</Txt>
          </Txt>
          <View style={{ gap: 12 }}>
            {pending.map((e) => (
              <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt weight="medium" size={14} numberOfLines={1}>{e.notes || categoryPath(byId.get(e.categoryId), byId)}</Txt>
                  <Txt size={12} color={t.tertiary}>{format(parseISO(e.date), 'd MMM')}</Txt>
                </View>
                <Txt weight="semibold" size={14} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(e.amount)}</Txt>
                <Pressable onPress={() => setReceiving(e)} accessibilityRole="button" style={({ pressed }) => ({ height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: t.surface, justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
                  <Txt weight="semibold" size={13} color={t.accentInk}>Received</Txt>
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}
      {receiving && <ReceivedForm key={receiving.id} expense={receiving} banks={(accounts ?? []).filter((a) => a.type === 'bank_account')} onClose={() => setReceiving(null)} />}
    </Card>
  )
}

/** Money came back for a reimbursable expense: how much, when, and into which bank account. Not counted as income. */
export function ReceivedForm({ expense, banks, onClose }: { expense: Expense; banks: PaymentAccount[]; onClose: () => void }) {
  const t = useTheme()
  const [amount, setAmount] = useState(String(expense.amount))
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [accountId, setAccountId] = useState(banks[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const n = toAmount(amount)

  async function save() {
    if (!(n > 0)) return
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Write the date as year-month-day, like 2026-12-13.')
    setBusy(true)
    setError('')
    try {
      await expenseRepo.settleReimbursements([expense], { amount: n, date, accountId: accountId || undefined })
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={expense.notes || 'Reimbursement'}>
      <Txt size={14} color={t.secondary}>You paid {formatCurrency(expense.amount)}.</Txt>
      <Input label="Amount received" value={amount} onChangeText={setAmount} money />
      <Input label="Date" value={date} onChangeText={setDate} placeholder="2026-12-13" />
      {banks.length > 0 && (
        <View>
          <Txt size={13} color={t.secondary} style={{ marginBottom: 10 }}>Which bank account? (optional)</Txt>
          <ChoiceRow>
            {banks.map((a) => (
              <Choice key={a.id} label={a.label} active={accountId === a.id} onPress={() => setAccountId(accountId === a.id ? '' : a.id)} />
            ))}
          </ChoiceRow>
        </View>
      )}
      <Txt size={12} color={t.tertiary} style={{ lineHeight: 18 }}>This marks the expense as paid back and adds the money to the account. It is not counted as income, so your first fruits and savings targets stay right.</Txt>
      {error ? <Txt size={13} color={t.danger}>{error}</Txt> : null}
      <Button title="Mark as received" onPress={save} loading={busy} disabled={!(n > 0)} />
    </Sheet>
  )
}
