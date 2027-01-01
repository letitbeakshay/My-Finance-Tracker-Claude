import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import clsx from 'clsx'
import { Check, ChevronDown, ChevronRight } from 'lucide-react'
import { BottomSheet } from '../ui/BottomSheet'
import { Button } from '../ui/button'
import { DateField, FieldLabel, V2_FIELD } from '../add/WizardChrome'
import { useAllCategories, useAllPaymentAccounts, useExpenses } from '../../hooks/useLiveData'
import { loanRepo } from '../../db/repository'
import { formatCurrency } from '../../lib/currency'
import { dueDefaults, dueLine, loanCategoryId, methodFor, type LoanDue } from '../../lib/loanDue'

/** Home: this month's loan payments. Ticking one adds the expense and marks the EMI paid in Loans. */
export function LoanDues({ dues, onOpenLoans }: { dues: LoanDue[]; onOpenLoans: () => void }) {
  const [picked, setPicked] = useState<LoanDue | null>(null)
  const [open, setOpen] = useState(false)
  if (dues.length === 0) return null
  const left = dues.filter((d) => !d.paid)
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3 min-h-11">
        <div className="min-w-0">
          <h2 className="text-white text-[19px] font-semibold tracking-[-0.015em]">Loan payments</h2>
          <p className="text-secondary text-[13px]">{left.length === 0 ? `All paid for ${format(new Date(), 'MMMM')}` : 'Tick one when you have paid it'}</p>
        </div>
        <button type="button" onClick={onOpenLoans} className="h-11 flex items-center gap-0.5 text-secondary text-[14px] font-medium shrink-0">
          See loans <ChevronRight size={16} strokeWidth={1.75} />
        </button>
      </div>
      <div className="fp-glass rounded-[22px] px-[18px] py-1">
        {dues.map((d) => (
          <button
            key={d.loan.id}
            type="button"
            role="checkbox"
            aria-checked={d.paid}
            aria-label={`${d.loan.name}, ${formatCurrency(d.row.emi)}, ${dueLine(d)}`}
            onClick={() => {
              setPicked(d)
              setOpen(true)
            }}
            className="w-full min-h-[62px] py-2 flex items-center gap-3.5 text-left transition-opacity duration-[var(--duration-quick)] active:opacity-60"
          >
            <span className={clsx('w-[26px] h-[26px] rounded-[8px] flex items-center justify-center shrink-0 transition-colors duration-[var(--duration-quick)]', d.paid ? 'bg-primary text-onfill' : 'border-[1.5px] border-[var(--f-5b655f,#5b655f)]')}>
              {d.paid && <Check size={17} strokeWidth={3} />}
            </span>
            <span className="flex-1 min-w-0">
              <span className={clsx('block text-[16px] font-[550] leading-snug truncate', d.paid ? 'text-secondary' : 'text-white')}>{d.loan.name}</span>
              <span className={clsx('block text-[13px] leading-snug', d.late ? 'text-danger' : 'text-secondary')}>{dueLine(d)}</span>
            </span>
            <span className={clsx('text-[16px] font-semibold tabular-nums shrink-0', d.paid ? 'text-secondary' : 'text-white')}>{formatCurrency(d.expense?.amount ?? d.row.emi)}</span>
          </button>
        ))}
      </div>
      <BottomSheet open={open} onClose={() => setOpen(false)} label="Loan payment">
        {picked && (picked.paid ? <PaidForm due={picked} onDone={() => setOpen(false)} /> : <PayForm key={`${picked.loan.id}:${picked.row.n}`} due={picked} onDone={() => setOpen(false)} />)}
      </BottomSheet>
    </section>
  )
}

function PayForm({ due, onDone }: { due: LoanDue; onDone: () => void }) {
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
      onDone()
    } catch {
      setError('Could not save it. Please check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <>
      <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em] pr-10 [overflow-wrap:anywhere]">{due.loan.name}</h2>
      <p className={clsx('text-[14px] mt-1 mb-[18px]', due.late ? 'text-danger' : 'text-secondary')}>
        EMI {due.row.n}, {formatCurrency(due.row.emi)}. {dueLine(due)}.
      </p>
      <div className="flex flex-col gap-4">
        <button type="button" role="checkbox" aria-checked={add} onClick={() => setAdd(!add)} className="flex items-center gap-3.5 rounded-[18px] bg-card px-[18px] py-3.5 text-left">
          <span className={clsx('w-[22px] h-[22px] rounded-[6px] flex items-center justify-center shrink-0', add ? 'bg-primary text-onfill' : 'border-[1.5px] border-[var(--f-5b655f,#5b655f)]')}>{add && <Check size={15} strokeWidth={3} />}</span>
          <span className="min-w-0">
            <span className="block text-white text-[15px] font-semibold">Add it to my expenses</span>
            {due.already && (
              <span className="block text-secondary text-[13px]">
                You already have {formatCurrency(due.already.amount)} for this on {format(parseISO(due.already.date), 'd MMM')}.
              </span>
            )}
          </span>
        </button>
        {add && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="min-w-0">
                <FieldLabel htmlFor="emi-amount">Amount</FieldLabel>
                <input id="emi-amount" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" className={V2_FIELD} />
              </div>
              <div className="min-w-0">
                <FieldLabel htmlFor="emi-date">Paid on</FieldLabel>
                <DateField id="emi-date" value={date} onChange={setDate} max={format(new Date(), 'yyyy-MM-dd')} long />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="emi-account">Paid from</FieldLabel>
              <div className="relative">
                <select id="emi-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={clsx(V2_FIELD, 'appearance-none pr-12')}>
                  {live.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                  <option value="">Cash</option>
                </select>
                <ChevronDown size={18} className="absolute right-[18px] top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
              </div>
            </div>
          </>
        )}
        {error && <p role="alert" className="text-danger text-[14px]">{error}</p>}
        <Button onClick={save} disabled={busy || (add && value <= 0)}>{busy ? 'Saving…' : 'Mark as paid'}</Button>
      </div>
    </>
  )
}

function PaidForm({ due, onDone }: { due: LoanDue; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function untick() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await loanRepo.unpayInstallment(due.loan, due.row.n)
      onDone()
    } catch {
      setError('Could not change it. Please check your connection and try again.')
      setBusy(false)
    }
  }
  return (
    <>
      <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em] pr-10 [overflow-wrap:anywhere]">{due.loan.name}</h2>
      <p className="text-secondary text-[14px] mt-1 mb-[18px]">
        EMI {due.row.n} is paid.{due.expense ? ` ${formatCurrency(due.expense.amount)} was added to your expenses on ${format(parseISO(due.expense.date), 'd MMM')}.` : ''}
      </p>
      {error && <p role="alert" className="text-danger text-[14px] mb-3">{error}</p>}
      <div className="flex flex-col gap-2.5">
        <Button onClick={onDone} disabled={busy}>Done</Button>
        <Button variant="secondary" onClick={untick} disabled={busy} className="text-danger!">{busy ? 'Saving…' : due.expense ? 'Untick and remove the expense' : 'Not paid: untick it'}</Button>
      </div>
    </>
  )
}
