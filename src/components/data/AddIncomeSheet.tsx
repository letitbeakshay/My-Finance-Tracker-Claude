import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { BottomSheet } from '../ui/BottomSheet'
import { Button } from '../ui/button'
import { Check, ChevronDown, Search } from 'lucide-react'
import { DateField, FieldLabel, PillSwitch, V2_FIELD } from '../add/WizardChrome'
import clsx from 'clsx'
import { expenseRepo, incomeRepo } from '../../db/repository'
import { useAllCategories, useExpenses } from '../../hooks/useLiveData'
import { pendingReimbursements, reimbursableIds } from '../../lib/reimbursement'
import { formatCurrency, getCurrency } from '../../lib/currency'
import { VERSES } from '../../lib/scripture'
import { showUndo } from '../../lib/toast'
import type { PaymentAccount } from '../../types'

interface AddIncomeSheetProps {
  open: boolean
  onClose: () => void
  bankAccounts: PaymentAccount[]
  givingPercent: number
  /** Lets the user go straight to recording what they set aside to give. */
  onGive?: (amount: number) => void
}

/** The bottom sheet used on the Dashboard. */
export function AddIncomeSheet(props: AddIncomeSheetProps) {
  return (
    <BottomSheet open={props.open} onClose={props.onClose}>
      <IncomeForm {...props} />
    </BottomSheet>
  )
}

/** The income form on its own: used in the sheet and in the Income tab of the entry screen. */
export function IncomeForm({ open, onClose, bankAccounts, givingPercent, onGive, embedded }: AddIncomeSheetProps & { embedded?: boolean }) {
  const [source, setSource] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [accountId, setAccountId] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [savedAmount, setSavedAmount] = useState<number | null>(null)
  const [isReimb, setIsReimb] = useState(false)
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [paidBack, setPaidBack] = useState<number | null>(null)
  const expenses = useExpenses()
  const categories = useAllCategories()
  const pending = useMemo(
    () => pendingReimbursements(expenses ?? [], reimbursableIds(categories ?? [])).sort((a, b) => (a.date < b.date ? 1 : -1)),
    [expenses, categories],
  )
  const [find, setFind] = useState('')
  const shownPending = useMemo(() => {
    const q = find.trim().toLowerCase()
    if (!q) return pending
    return pending.filter((e) => `${e.notes ?? ''} ${format(new Date(e.date), 'd MMM yyyy')} ${e.amount}`.toLowerCase().includes(q))
  }, [pending, find])
  const tickedTotal = pending.filter((e) => ticked.has(e.id)).reduce((s, e) => s + e.amount, 0)

  useEffect(() => {
    if (open) {
      setSource('')
      setAmount('')
      setDate(format(new Date(), 'yyyy-MM-dd'))
      setAccountId('')
      setNotes('')
      setError('')
      setSavedAmount(null)
      setIsReimb(false)
      setTicked(new Set())
      setPaidBack(null)
    }
  }, [open])

  const numericAmount = parseFloat(amount) || 0
  const canSave = (isReimb ? ticked.size > 0 || !!source.trim() : !!source.trim()) && numericAmount > 0 && !saving

  async function handleSave() {
    if (!canSave) return
    setSaving(true)
    setError('')
    try {
      if (isReimb) {
        await expenseRepo.settleReimbursements(pending.filter((e) => ticked.has(e.id)), { amount: numericAmount, date, accountId: accountId || undefined })
        setPaidBack(numericAmount)
        return
      }
      const savedIncome = await incomeRepo.add({
        source: source.trim(),
        amount: numericAmount,
        date,
        accountId: accountId || undefined,
        notes: notes.trim() || undefined,
      })
      setSavedAmount(numericAmount)
      showUndo(`Added ${formatCurrency(numericAmount)} income · ${source.trim()}`, () => incomeRepo.remove(savedIncome.id))
    } catch {
      setError('Could not save. Please check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {paidBack !== null ? (
        <>
          <h2 className="text-white text-[20px] font-bold mb-1">Paid back</h2>
          <p className="text-secondary text-[15px] mb-5">
            {formatCurrency(paidBack)} recorded as money returned. It is not counted as income, so your first fruits stay right.
          </p>
          <Button onClick={onClose}>Done</Button>
        </>
      ) : savedAmount !== null ? (
        <FirstFruitsPrompt
          firstFruits={(savedAmount * givingPercent) / 100}
          givingPercent={givingPercent}
          onDone={onClose}
          onGive={onGive}
        />
      ) : (
        <>
      {!embedded && <h2 className="text-white text-[22px] font-semibold mb-4">Add income</h2>}
      <div className="flex flex-col gap-4">
      {pending.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <h3 className="text-[19px] font-semibold text-white leading-tight">Is this money paid back to you?</h3>
          <PillSwitch
            label="Is this money paid back to you?"
            tone="green"
            value={isReimb ? 'yes' : 'no'}
            onChange={(v) => setIsReimb(v === 'yes')}
            options={[
              { value: 'no', label: 'No, it is income' },
              { value: 'yes', label: 'Yes, a reimbursement' },
            ]}
          />
        </div>
      )}
      {isReimb && (
        <div className="flex flex-col gap-2.5">
          <h3 className="text-[19px] font-semibold text-white leading-tight">Which expenses did it cover?</h3>
          {pending.length > 4 && (
            <label className="flex items-center gap-2.5 h-[50px] px-[18px] rounded-[25px] bg-[#fff] focus-within:shadow-[inset_0_0_0_2px_#317352]">
              <Search size={18} className="text-secondary shrink-0" />
              <input
                type="search"
                value={find}
                onChange={(e) => setFind(e.target.value)}
                placeholder="Search by name, date or amount"
                aria-label="Search the expenses waiting to be paid back"
                className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[15px] text-white placeholder:text-tertiary"
              />
            </label>
          )}
          <div className="flex flex-col gap-2.5 max-h-[32dvh] overflow-y-auto">
            {shownPending.map((e) => {
              const on = ticked.has(e.id)
              return (
                <button
                  key={e.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => {
                    const next = new Set(ticked)
                    if (on) next.delete(e.id)
                    else next.add(e.id)
                    setTicked(next)
                    const total = pending.filter((x) => next.has(x.id)).reduce((s, x) => s + x.amount, 0)
                    setAmount(total ? String(Math.round(total * 100) / 100) : '')
                    if (!source.trim()) setSource('Reimbursement')
                  }}
                  className={clsx('flex items-center gap-3.5 rounded-[22px] px-[18px] py-3.5 text-left', on ? 'bg-[#E3EFE8]' : 'bg-[#fff] shadow-[0_1px_3px_rgba(31,45,39,0.05)]')}
                >
                  <span className={clsx('w-[22px] h-[22px] rounded-[5px] flex items-center justify-center shrink-0', on ? 'bg-primary text-[#fff]' : 'border-[1.5px] border-[#5B655F]')}>
                    {on && <Check size={15} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-white text-[16px] font-semibold [overflow-wrap:break-word]">{e.notes || 'Reimbursable expense'}</span>
                    <span className="block text-secondary text-[13px]">{format(new Date(e.date), 'd MMM')}</span>
                  </span>
                  <span className="text-white text-[16px] font-semibold tabular-nums">{formatCurrency(e.amount)}</span>
                </button>
              )
            })}
          </div>
          {ticked.size > 0 && numericAmount !== tickedTotal && (
            <p className="text-[13px]" style={{ color: '#8A5A14' }}>You ticked {formatCurrency(tickedTotal)} but entered {formatCurrency(numericAmount)}. Check the amount.</p>
          )}
        </div>
      )}
        <div>
          <FieldLabel htmlFor="inc-source">Source</FieldLabel>
          <input id="inc-source" autoFocus={!embedded} value={source} onChange={(e) => setSource(e.target.value)} placeholder="e.g. Salary" className={V2_FIELD} />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <FieldLabel htmlFor="inc-amount">Amount</FieldLabel>
            <input
              id="inc-amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
              inputMode="decimal"
              placeholder={`${getCurrency().symbol.trim()}0`}
              className={V2_FIELD}
            />
          </div>
          <div className="min-w-0">
            <FieldLabel htmlFor="inc-date">Date</FieldLabel>
            <DateField id="inc-date" value={date} onChange={setDate} long />
          </div>
        </div>
        {bankAccounts.length > 0 && (
          <div>
            <FieldLabel htmlFor="inc-account">Received in</FieldLabel>
            <div className="relative">
              <select id="inc-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={clsx(V2_FIELD, 'appearance-none pr-12', !accountId && 'text-tertiary font-normal')}>
                <option value="">Optional</option>
                {bankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={18} className="absolute right-[18px] top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
            </div>
          </div>
        )}
        <div>
          <FieldLabel htmlFor="inc-notes">Notes</FieldLabel>
          <input id="inc-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" className={V2_FIELD} />
        </div>
      {error && <p className="text-danger text-[14px]">{error}</p>}
      </div>
      <button
        type="button"
        onClick={handleSave}
        disabled={!canSave}
        className={clsx('w-full h-14 mt-8 rounded-[28px] text-[17px] font-semibold active:scale-[0.98] transition-transform', canSave ? 'fp-gradient' : 'bg-[#D6E2DA] text-[#7E8A83]')}
      >
        {isReimb ? 'Record money paid back' : 'Add income'}
      </button>
        </>
      )}
    </>
  )
}

function FirstFruitsPrompt({
  firstFruits,
  givingPercent,
  onDone,
  onGive,
}: {
  firstFruits: number
  givingPercent: number
  onDone: () => void
  onGive?: (amount: number) => void
}) {
  return (
    <>
      <h2 className="text-white text-[20px] font-bold mb-1">Income recorded</h2>
      <p className="text-secondary text-[15px] mb-5">Thank you, Lord, for providing.</p>
      {givingPercent > 0 && (
        <div className="bg-giving-soft border border-giving/30 rounded-2xl p-4 mb-5">
          <p className="text-giving text-[13px] font-semibold mb-1">First fruits</p>
          <p className="fp-amount text-white text-[24px] mb-2">{formatCurrency(firstFruits)}</p>
          <p className="text-secondary text-[14px] italic">
            “{VERSES.firstFruits.text}” — {VERSES.firstFruits.ref}
          </p>
        </div>
      )}
      <div className="flex gap-3">
        <Button variant="secondary" onClick={onDone}>
          Done
        </Button>
        {givingPercent > 0 && onGive && (
          <Button
            onClick={() => {
              onDone()
              onGive(firstFruits)
            }}
          >
            Give now
          </Button>
        )}
      </div>
    </>
  )
}
