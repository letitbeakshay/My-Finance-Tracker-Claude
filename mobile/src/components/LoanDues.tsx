import { useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { format, parseISO } from 'date-fns'
import { Check, ChevronRight } from 'lucide-react-native'
import { loanRepo } from '@shared/db/repository'
import { useAllCategories, useAllPaymentAccounts, useExpenses } from '@shared/hooks/useLiveData'
import { formatCurrency } from '@shared/lib/currency'
import { dueDefaults, dueLine, loanCategoryId, methodFor, type LoanDue } from '@shared/lib/loanDue'
import { DateBox, Field, Label } from '@/components/addkit'
import { Choice, ChoiceRow, Sheet } from '@/components/kit'
import { openSection } from '@/components/section'
import { Button, Txt } from '@/components/ui'
import { useTheme } from '@/theme'
import { fill } from '@shared/lib/tones'

function Box({ on, size }: { on: boolean; size: number }) {
  const t = useTheme()
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.primary : 'transparent', borderWidth: on ? 0 : 1.5, borderColor: fill('#5B655F') }}>
      {on && <Check size={size * 0.65} color={t.onPrimary} strokeWidth={3} />}
    </View>
  )
}

/** Home: this month's loan payments, as on the web. Ticking one adds the expense and marks the EMI paid in Loans. */
export function LoanDues({ dues }: { dues: LoanDue[] }) {
  const t = useTheme()
  const [picked, setPicked] = useState<LoanDue | null>(null)
  if (dues.length === 0) return null
  const left = dues.filter((d) => !d.paid)
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 }}>
        <View style={{ flexShrink: 1 }}>
          <Txt weight="semibold" size={19} style={{ letterSpacing: -0.3 }}>Loan payments</Txt>
          <Txt size={13} color={t.secondary}>{left.length === 0 ? `All paid for ${format(new Date(), 'MMMM')}` : 'Tick one when you have paid it'}</Txt>
        </View>
        <Pressable onPress={() => openSection('loans')} accessibilityRole="link" style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Txt weight="medium" size={14} color={t.secondary}>See loans</Txt>
          <ChevronRight size={16} color={t.secondary} strokeWidth={1.75} />
        </Pressable>
      </View>
      <View style={{ backgroundColor: t.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 4, boxShadow: t.shadow }}>
        {dues.map((d) => (
          <Pressable key={d.loan.id} onPress={() => setPicked(d)} accessibilityRole="checkbox" accessibilityState={{ checked: d.paid }} accessibilityLabel={`${d.loan.name}, ${formatCurrency(d.row.emi)}, ${dueLine(d)}`} style={({ pressed }) => ({ minHeight: 62, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed ? 0.6 : 1 })}>
            <Box on={d.paid} size={26} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt weight="medium" size={16} numberOfLines={1} color={d.paid ? t.secondary : t.text}>{d.loan.name}</Txt>
              <Txt size={13} color={d.late ? t.danger : t.secondary}>{dueLine(d)}</Txt>
            </View>
            <Txt weight="semibold" size={16} color={d.paid ? t.secondary : t.text} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(d.expense?.amount ?? d.row.emi)}</Txt>
          </Pressable>
        ))}
      </View>
      {picked && (picked.paid ? <PaidSheet due={picked} onClose={() => setPicked(null)} /> : <PaySheet due={picked} onClose={() => setPicked(null)} />)}
    </View>
  )
}

function PaySheet({ due, onClose }: { due: LoanDue; onClose: () => void }) {
  const t = useTheme()
  const accounts = useAllPaymentAccounts()
  const expenses = useExpenses()
  const categories = useAllCategories()
  const [start] = useState(() => dueDefaults(due, accounts ?? [], expenses ?? [], new Date()))
  const [amount, setAmount] = useState(start.amount)
  const [date, setDate] = useState(start.date)
  const [accountId, setAccountId] = useState(start.accountId)
  const [add, setAdd] = useState(start.addExpense)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const value = parseFloat(amount) || 0
  const live = (accounts ?? []).filter((a) => !a.archived)
  const today = format(new Date(), 'yyyy-MM-dd')
  // Without the browser's date picker: today, or the day it was due.
  const days = [...new Set([today, ...(due.row.date && due.row.date < today ? [due.row.date] : [])])]

  async function save() {
    if (busy || (add && value <= 0)) return
    setBusy(true)
    setError('')
    try {
      await loanRepo.payInstallment(due.loan, due.row.n, {
        date,
        expense: add
          ? { amount: value, paymentMethod: methodFor(live.find((a) => a.id === accountId)), accountId: accountId || undefined, categoryId: loanCategoryId(due.loan, categories ?? [], expenses ?? []) }
          : undefined,
      })
      onClose()
    } catch {
      setError('Could not save it. Check your internet and try again.')
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={due.loan.name}>
      <Txt size={14} color={due.late ? t.danger : t.secondary}>EMI {due.row.n}, {formatCurrency(due.row.emi)}. {dueLine(due)}.</Txt>
      <Pressable onPress={() => setAdd(!add)} accessibilityRole="checkbox" accessibilityState={{ checked: add }} accessibilityLabel="Add it to my expenses" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, backgroundColor: t.card, paddingHorizontal: 18, paddingVertical: 14 }}>
        <Box on={add} size={22} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt weight="semibold" size={15}>Add it to my expenses</Txt>
          {due.already && <Txt size={13} color={t.secondary}>You already have {formatCurrency(due.already.amount)} for this on {format(parseISO(due.already.date), 'd MMM')}.</Txt>}
        </View>
      </Pressable>
      {add && (
        <>
          <View>
            <Label>Amount</Label>
            <Field value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" accessibilityLabel="Amount" />
          </View>
          <View>
            <Label>Paid on</Label>
            {Platform.OS === 'web' ? (
              <DateBox value={date} onChange={setDate} long />
            ) : (
              <ChoiceRow>{days.map((d) => <Choice key={d} label={d === today ? 'Today' : format(parseISO(d), 'd MMM')} active={date === d} onPress={() => setDate(d)} />)}</ChoiceRow>
            )}
          </View>
          <View>
            <Label>Paid from</Label>
            <ChoiceRow>
              {live.map((a) => <Choice key={a.id} label={a.label} active={accountId === a.id} onPress={() => setAccountId(a.id)} />)}
              <Choice label="Cash" active={!accountId} onPress={() => setAccountId('')} />
            </ChoiceRow>
          </View>
        </>
      )}
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <Button title="Mark as paid" onPress={save} loading={busy} disabled={add && value <= 0} />
    </Sheet>
  )
}

function PaidSheet({ due, onClose }: { due: LoanDue; onClose: () => void }) {
  const t = useTheme()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function untick() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await loanRepo.unpayInstallment(due.loan, due.row.n)
      onClose()
    } catch {
      setError('Could not change it. Check your internet and try again.')
      setBusy(false)
    }
  }
  return (
    <Sheet open onClose={onClose} title={due.loan.name}>
      <Txt size={15} color={t.secondary}>
        EMI {due.row.n} is paid.{due.expense ? ` ${formatCurrency(due.expense.amount)} was added to your expenses on ${format(parseISO(due.expense.date), 'd MMM')}.` : ''}
      </Txt>
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <Button title="Done" onPress={onClose} disabled={busy} />
      <Button variant="secondary" title={due.expense ? 'Untick and remove the expense' : 'Not paid: untick it'} textColor={t.danger} onPress={untick} loading={busy} />
    </Sheet>
  )
}
