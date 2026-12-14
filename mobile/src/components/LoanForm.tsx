import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { loanRepo } from '@shared/db/repository'
import { formatCurrency } from '@shared/lib/currency'
import { emiFor, loanStats } from '@shared/lib/loanMath'
import type { Loan, LoanKind } from '@shared/types'
import { Button, Txt } from '@/components/ui'
import { Choice, ChoiceRow, Input, Sheet, errorText, fromAmount, toAmount } from '@/components/kit'
import { useTheme } from '@/theme'

/** Add a loan, or change one: the amount, rate and tenure work out the EMI, as in the web app. */
export function LoanForm({ loan, onClose }: { loan?: Loan; onClose: () => void }) {
  const t = useTheme()
  const [kind, setKind] = useState<LoanKind>(loan?.kind ?? 'borrowed')
  const [name, setName] = useState(loan?.name ?? '')
  const [principal, setPrincipal] = useState(fromAmount(loan?.principal))
  const [rate, setRate] = useState(fromAmount(loan?.interestRate))
  const [tenure, setTenure] = useState(fromAmount(loan?.tenureMonths))
  const [emi, setEmi] = useState(fromAmount(loan?.emi))
  const [emisPaid, setEmisPaid] = useState(loan?.emisPaid ? String(loan.emisPaid) : '')
  const [amountPaid, setAmountPaid] = useState(loan && !loan.emisPaid && loan.paid ? String(loan.paid) : '')
  const [nextDue, setNextDue] = useState(loan?.nextDueDate ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const P = toAmount(principal) || 0
  const R = toAmount(rate) || 0
  const T = Math.floor(toAmount(tenure) || 0)
  const typedEmi = toAmount(emi) || 0
  const autoEmi = P > 0 && T > 0 ? Math.round(emiFor(P, R, T)) : 0
  const K = Math.floor(toAmount(emisPaid) || 0)
  const draft = useMemo(
    () => ({ principal: P, paid: toAmount(amountPaid) || 0, emi: typedEmi || autoEmi || undefined, interestRate: R || undefined, tenureMonths: T || undefined, emisPaid: K, nextDueDate: nextDue || undefined }),
    [P, amountPaid, typedEmi, autoEmi, R, T, K, nextDue],
  )
  const stats = useMemo(() => loanStats(draft), [draft])

  async function save() {
    if (!name.trim()) return setError('Give it a name, like “Home loan — PNB”.')
    if (!(P > 0)) return setError('Enter the loan amount.')
    if (nextDue && !/^\d{4}-\d{2}-\d{2}$/.test(nextDue)) return setError('Write the due date as year-month-day, like 2027-01-05.')
    setBusy(true)
    setError('')
    try {
      const input = {
        name: name.trim(),
        kind,
        principal: P,
        paid: Math.min(P, stats.hasPlan ? stats.principalPaid : draft.paid),
        emi: draft.emi,
        interestRate: draft.interestRate,
        tenureMonths: draft.tenureMonths,
        emisPaid: K,
        nextDueDate: draft.nextDueDate,
        schedule: null,
      }
      if (loan) await loanRepo.update(loan, input)
      else await loanRepo.add(input)
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={loan ? 'Change loan' : 'Add a loan'}>
      <ChoiceRow>
        <Choice label="I borrowed" active={kind === 'borrowed'} onPress={() => setKind('borrowed')} />
        <Choice label="I lent" active={kind === 'lent'} onPress={() => setKind('lent')} />
      </ChoiceRow>
      <Input label="Name" value={name} onChangeText={setName} placeholder={kind === 'lent' ? 'e.g. Lent to Ravi' : 'e.g. Home loan — PNB'} autoFocus={!loan} />
      <Input label={kind === 'lent' ? 'Amount lent' : 'Loan amount (the amount you took)'} value={principal} onChangeText={setPrincipal} money placeholder="e.g. 900000" />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Input label="Interest (% a year)" value={rate} onChangeText={setRate} money placeholder="e.g. 8.5" /></View>
        <View style={{ flex: 1 }}><Input label="Total months" value={tenure} onChangeText={setTenure} money placeholder="e.g. 240" /></View>
      </View>
      <Input label={autoEmi && !typedEmi ? `Monthly EMI (worked out: ${formatCurrency(autoEmi)})` : 'Monthly EMI'} value={emi} onChangeText={setEmi} money placeholder={autoEmi ? String(autoEmi) : 'e.g. 11598'} />
      <Input label="EMIs already paid" value={emisPaid} onChangeText={setEmisPaid} money placeholder="e.g. 14" />
      {!stats.hasPlan && <Input label="Or the amount already paid (no EMI plan)" value={amountPaid} onChangeText={setAmountPaid} money placeholder="e.g. 50000" />}
      <Input label="Next EMI due date (optional)" value={nextDue} onChangeText={setNextDue} placeholder="2027-01-05" />
      {stats.hasPlan && (
        <Txt size={13} color={t.secondary} style={{ lineHeight: 19 }}>
          {formatCurrency(stats.outstanding)} still owed · {stats.remainingEmis} EMIs left{stats.remainingInterest ? ` · ${formatCurrency(stats.remainingInterest)} interest to come` : ''}
        </Txt>
      )}
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <Button variant="gradient" title={loan ? 'Save changes' : 'Add loan'} onPress={save} loading={busy} />
    </Sheet>
  )
}
