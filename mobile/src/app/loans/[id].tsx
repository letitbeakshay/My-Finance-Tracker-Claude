import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { format, parseISO } from 'date-fns'
import { Check, Pencil } from 'lucide-react-native'
import { loanRepo } from '@shared/db/repository'
import { useLoans } from '@shared/hooks/useLiveData'
import { formatCurrency } from '@shared/lib/currency'
import { buildSchedule, loanStats, runningBalances } from '@shared/lib/loanMath'
import type { Loan } from '@shared/types'
import { BigNumber, Button, Card, HeroCard, IconChip, Screen, SectionTitle, Txt, useIsWide } from '@/components/ui'
import { BackHeader, Empty, Input, Meter, Sheet, confirm, errorText, goBack, toAmount } from '@/components/kit'
import { LoanForm } from '@/components/LoanForm'
import { useMonth } from '@/lib/month'
import { useTheme } from '@/theme'

/** One loan: what is left, interest, the repayment schedule (tick EMIs as paid), and payments. */
export default function LoanDetailScreen() {
  const t = useTheme()
  const wide = useIsWide()
  useMonth()
  const { id } = useLocalSearchParams<{ id: string }>()
  const loans = useLoans()
  const loan = loans?.find((l) => l.id === id)
  const [editing, setEditing] = useState(false)
  const [paying, setPaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const rows = useMemo(() => (loan ? buildSchedule(loan) : []), [loan])
  const balances = useMemo(() => (loan ? runningBalances(loan.principal, rows) : []), [loan, rows])
  if (!loan) {
    return (
      <Screen maxWidth={860}>
        <BackHeader title="Loan" />
        <Card><Empty>{loans ? 'This loan is no longer here.' : 'Loading…'}</Empty></Card>
      </Screen>
    )
  }
  const s = loanStats(loan)
  const pct = loan.principal > 0 ? ((loan.principal - s.outstanding) / loan.principal) * 100 : 0
  const firstUnpaid = rows.findIndex((r) => !r.paid)
  const visible = showAll ? rows : rows.slice(Math.max(0, firstUnpaid - 2), Math.max(0, firstUnpaid - 2) + 8)

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!(await confirm(`Delete ${loan!.name}?`, 'The loan and its schedule are removed. Expenses you recorded for EMIs stay.'))) return
    await run(() => loanRepo.remove(loan!.id))
    goBack()
  }

  return (
    <Screen maxWidth={980}>
      <BackHeader
        title={loan.name}
        right={
          <IconChip label="Change loan" onPress={() => setEditing(true)}>
            <Pencil size={17} color={t.text} strokeWidth={1.8} />
          </IconChip>
        }
      />
      <HeroCard style={{ marginBottom: 16 }}>
        <Txt size={14} color="rgba(255,255,255,0.85)">{loan.closed ? 'Closed' : loan.kind === 'lent' ? 'Still to come back' : 'Still owed'}</Txt>
        <BigNumber size={42} color="#ffffff" style={{ marginTop: 8 }}>{formatCurrency(s.outstanding)}</BigNumber>
        <View style={{ marginTop: 14, gap: 6 }}>
          <Meter pct={pct} color="#ffffff" track="rgba(255,255,255,0.3)" />
          <Txt size={12} color="rgba(255,255,255,0.85)">{Math.round(pct)}% of {formatCurrency(loan.principal)} {loan.kind === 'lent' ? 'returned' : 'paid off'}</Txt>
        </View>
        {s.hasPlan && (
          <View style={{ flexDirection: 'row', marginTop: 16 }}>
            <Stat label="EMI" value={formatCurrency(s.emi)} />
            <Stat label="EMIs left" value={`${s.remainingEmis ?? 0}`} />
            <Stat label="Clears" value={s.payoffDate ? format(parseISO(s.payoffDate), 'MMM yyyy') : '—'} />
          </View>
        )}
      </HeroCard>

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: 'flex-start' }}>
        <View style={{ flex: wide ? 1 : undefined, alignSelf: 'stretch', gap: 16 }}>
          {!loan.closed && (
            <Card>
              <SectionTitle>Record a payment</SectionTitle>
              {s.hasPlan && firstUnpaid >= 0 && (
                <Button variant="gradient" title={`EMI ${rows[firstUnpaid].n} paid · ${formatCurrency(rows[firstUnpaid].emi)}`} onPress={() => run(() => loanRepo.recordEmi(loan))} loading={busy} icon={<Check size={17} color={t.onPrimary} />} />
              )}
              <Button variant="secondary" title={loan.kind === 'lent' ? 'Money came back' : 'Another amount'} onPress={() => setPaying(true)} style={{ marginTop: 10 }} />
            </Card>
          )}
          {s.hasPlan && (
            <Card>
              <SectionTitle>Interest</SectionTitle>
              <View style={{ gap: 8 }}>
                <Row label="Interest paid so far" value={formatCurrency(s.interestPaid)} />
                <Row label="Interest still to come" value={formatCurrency(s.remainingInterest ?? 0)} />
                <Row label="Total interest" value={formatCurrency(s.totalInterest ?? 0)} />
                <Row label="Still to pay in EMIs" value={formatCurrency(s.remainingPayable ?? 0)} />
                {loan.interestRate ? <Row label="Rate" value={`${loan.interestRate}% a year`} /> : null}
              </View>
            </Card>
          )}
          <Button variant="danger" title="Delete this loan" onPress={remove} />
        </View>

        {s.hasPlan && (
          <Card padded={false} style={{ flex: wide ? 1.2 : undefined, alignSelf: 'stretch' }}>
            <View style={{ padding: 20, paddingBottom: 6 }}>
              <SectionTitle>Schedule</SectionTitle>
              <Txt size={12} color={t.tertiary} style={{ marginTop: -8 }}>Tap an EMI to mark it paid or not paid.</Txt>
            </View>
            {visible.map((r) => {
              const i = rows.indexOf(r)
              return (
                <Pressable key={r.n} disabled={busy} onPress={() => run(() => loanRepo.setInstallmentPaid(loan, r.n, !r.paid))} accessibilityRole="checkbox" accessibilityState={{ checked: r.paid }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 11, borderTopWidth: 1, borderColor: t.border, opacity: pressed ? 0.7 : 1 })}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: r.paid ? t.positive : 'transparent', borderWidth: r.paid ? 0 : 1.5, borderColor: t.border }}>
                    {r.paid && <Check size={14} color="#ffffff" strokeWidth={2.6} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt weight="medium" size={14}>EMI {r.n}{r.date ? ` · ${format(parseISO(r.date), 'd MMM yyyy')}` : ''}</Txt>
                    <Txt size={12} color={t.tertiary}>{formatCurrency(r.principal)} principal · {formatCurrency(r.interest)} interest</Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Txt weight="semibold" size={14}>{formatCurrency(r.emi)}</Txt>
                    <Txt size={11.5} color={t.tertiary}>left {formatCurrency(balances[i] ?? 0)}</Txt>
                  </View>
                </Pressable>
              )
            })}
            {rows.length > visible.length && <Button variant="secondary" title={`Show all ${rows.length} EMIs`} onPress={() => setShowAll(true)} style={{ margin: 16, height: 44 }} />}
          </Card>
        )}
      </View>

      {editing && <LoanForm loan={loan} onClose={() => setEditing(false)} />}
      {paying && <PaymentForm loan={loan} onClose={() => setPaying(false)} />}
    </Screen>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Txt size={12} color="rgba(255,255,255,0.8)">{label}</Txt>
      <Txt weight="semibold" size={16} color="#ffffff">{value}</Txt>
    </View>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Txt size={14} color={t.secondary}>{label}</Txt>
      <Txt weight="semibold" size={14}>{value}</Txt>
    </View>
  )
}

function PaymentForm({ loan, onClose }: { loan: Loan; onClose: () => void }) {
  const t = useTheme()
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    const v = toAmount(amount)
    if (!(v > 0)) return setError('Enter the amount.')
    setBusy(true)
    try {
      await loanRepo.recordPayment(loan, v)
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  return (
    <Sheet open onClose={onClose} title={loan.kind === 'lent' ? 'Money came back' : 'Record a payment'}>
      <Input label="Amount" value={amount} onChangeText={setAmount} money autoFocus hint={`${formatCurrency(Math.max(0, loan.principal - loan.paid))} is still open. The loan closes once it is all paid.`} />
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <Button variant="gradient" title="Save" onPress={save} loading={busy} />
    </Sheet>
  )
}
