import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Mic, Square, X } from 'lucide-react'
import { format } from 'date-fns'
import { BottomSheet } from '../ui/BottomSheet'
import { Button } from '../ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useCategories, useExpenses, usePaymentAccounts, useSavingsPlans, useSettings } from '../../hooks/useLiveData'
import { expenseRepo } from '../../db/repository'
import { buildTree, suggestedType } from '../../lib/categoryTree'
import { formatCurrency, getCurrency } from '../../lib/currency'
import { lastAccountFor, rememberAccount, usualAccountFor } from '../../lib/lastAccount'
import { canListen, KEYBOARD_MIC, listen, type Listening } from '../../lib/speech'
import { understand } from '../../lib/spokenExpense'
import { showUndo } from '../../lib/toast'
import { VERSES } from '../../lib/scripture'
import { DateField } from './WizardChrome'
import { EXPENSE_TYPE_LABELS, PAYMENT_METHOD_ACCOUNT_TYPE, PAYMENT_METHOD_LABELS, type ExpenseType, type PaymentMethod } from '../../types'

interface Draft {
  key: number
  amount: string
  note: string
  date: string
  categoryId: string | null
  type: ExpenseType | null
  necessary?: boolean
  method: PaymentMethod
  accountId: string | null
}

const FIELD = 'w-full h-12 bg-bg border-0 rounded-2xl px-4 text-white text-[16px] font-[550] placeholder:text-tertiary placeholder:font-normal outline-none focus:shadow-[inset_0_0_0_2px_#317352]'
const PICK = '!h-12 w-full min-w-0 rounded-2xl border-0 bg-bg px-4 text-[15px] font-[550] text-white shadow-none'
const OPTION = 'min-h-11 px-3 text-[15px] focus:bg-accent-soft focus:text-accent-ink not-data-[variant=destructive]:focus:**:text-accent-ink'

let nextKey = 0

/** Say (or type) what you spent in your own words, check what was understood, and save: one expense or several at once. */
export function SpeakExpense({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  return (
    <BottomSheet open={open} onClose={onClose} label="Say what you spent">
      {open && <Body onSaved={onSaved} />}
    </BottomSheet>
  )
}

function Body({ onSaved }: { onSaved: () => void }) {
  const categories = useCategories()
  const accounts = usePaymentAccounts()
  const expenses = useExpenses()
  const plans = useSavingsPlans()
  const settings = useSettings()
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [problem, setProblem] = useState('')
  const [drafts, setDrafts] = useState<Draft[] | null>(null)
  const [pausing, setPausing] = useState(false)
  const [busy, setBusy] = useState(false)
  const session = useRef<Listening | null>(null)
  const heard = useRef('')

  const byId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  const tree = useMemo(() => buildTree(categories ?? []), [categories])

  const work = useCallback(
    (said: string) => {
      const { expenses: found, income } = understand(said, { categories: categories ?? [], expenses: expenses ?? [], accounts: accounts ?? [] })
      if (income) return setProblem('That sounds like money coming in. Close this and choose Income at the top to add it.')
      if (!found.length) return setProblem('I could not find an amount in that. Try something like “250 for groceries”.')
      setProblem('')
      setDrafts(
        found.map((e) => {
          const method = e.paymentMethod ?? 'upi'
          return {
            key: ++nextKey,
            amount: String(e.amount),
            note: e.note,
            date: e.date,
            categoryId: e.categoryId ?? null,
            type: e.type ?? null,
            necessary: e.pleasesGod,
            method,
            accountId: e.accountId ?? usualAccountFor(method, accounts ?? [], expenses ?? []),
          }
        }),
      )
    },
    [categories, expenses, accounts],
  )
  const latestWork = useRef(work)
  useEffect(() => {
    latestWork.current = work
  })

  const start = useCallback(() => {
    session.current?.cancel()
    setProblem('')
    setText('')
    heard.current = ''
    const lang = navigator.language?.startsWith('en') && getCurrency().code !== 'INR' ? navigator.language : 'en-IN'
    const s = listen(lang, {
      text: (t) => {
        heard.current = t
        setText(t)
      },
      end: (why) => {
        session.current = null
        setListening(false)
        if (heard.current) latestWork.current(heard.current)
        else setProblem(why ?? 'I did not hear anything. Tap the microphone to try again.')
      },
    })
    session.current = s
    setListening(!!s)
    if (!s) setProblem(KEYBOARD_MIC)
  }, [])

  // Opening the sheet was the tap that asked for it: start listening straight away.
  useEffect(() => {
    start()
    return () => session.current?.cancel()
  }, [start])

  const change = (key: number, to: Partial<Draft>) => setDrafts((all) => (all ?? []).map((d) => (d.key === key ? { ...d, ...to } : d)))
  const ready = !!drafts?.length && drafts.every((d) => parseFloat(d.amount) > 0 && d.categoryId && d.type)
  const total = (drafts ?? []).reduce((s, d) => s + (parseFloat(d.amount) || 0), 0)
  const threshold = settings?.pauseThreshold ?? 2000
  const large = (drafts ?? []).find((d) => d.type === 'want' && threshold > 0 && parseFloat(d.amount) >= threshold)

  async function save(paused = false) {
    if (!drafts || !ready || busy) return
    if (large && !paused) return setPausing(true)
    setPausing(false)
    setBusy(true)
    setProblem('')
    const saved: string[] = []
    try {
      for (const d of drafts) {
        const plan = d.type === 'savings' ? lastAccountFor('savings_plan') : null
        const row = await expenseRepo.add({
          amount: parseFloat(d.amount),
          categoryId: d.categoryId!,
          type: d.type!,
          paymentMethod: d.method,
          accountId: d.accountId ?? undefined,
          notes: d.note.trim() || undefined,
          date: d.date,
          pleasesGod: d.necessary,
          savingsPlanId: plan && plans?.some((p) => p.id === plan && !p.closed) ? plan : undefined,
        })
        saved.push(row.id)
        rememberAccount(d.method, d.accountId)
      }
      showUndo(saved.length === 1 ? `Saved ${formatCurrency(total)}${drafts[0].note.trim() ? ` · ${drafts[0].note.trim()}` : ''}` : `Saved ${saved.length} expenses · ${formatCurrency(total)}`, async () => {
        for (const id of saved) await expenseRepo.remove(id)
      })
      onSaved()
    } catch {
      // Keep only the ones that are not saved yet, so trying again never saves one twice.
      setDrafts(drafts.slice(saved.length))
      setProblem(saved.length ? `${saved.length} saved. The rest could not be saved. Check your connection and try again.` : 'Could not save. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (pausing && large)
    return (
      <>
        <h2 className="text-white text-[21px] font-bold mb-1">Count the cost</h2>
        <p className="text-secondary text-[15px] mb-4">{formatCurrency(parseFloat(large.amount))} is a large want. Pause before you save it.</p>
        <p className="text-giving text-[14px] italic mb-6">
          “{VERSES.countCost.text}” — {VERSES.countCost.ref}
        </p>
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => setPausing(false)}>Not now</Button>
          <Button onClick={() => save(true)}>I’ve prayed — save</Button>
        </div>
      </>
    )

  if (drafts)
    return (
      <>
        <h2 className="text-white text-[21px] font-bold mb-1">Is this right?</h2>
        <p className="text-secondary text-[14px] mb-4 [overflow-wrap:anywhere]">“{text}”</p>
        <div className="flex flex-col gap-3">
          {drafts.map((d) => (
            <div key={d.key} role="group" aria-label={d.note || 'Expense'} className="rounded-[22px] bg-[#fff] p-3.5 flex flex-col gap-2.5">
              <div className="flex gap-2.5">
                <label className="relative w-[42%] shrink-0">
                  <span className="sr-only">Amount</span>
                  <span className="absolute left-4 top-0 h-12 flex items-center text-white text-[16px] font-[550]">{getCurrency().symbol.trim()}</span>
                  <input
                    value={d.amount}
                    onChange={(e) => change(d.key, { amount: e.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') })}
                    inputMode="decimal"
                    className={clsx(FIELD, 'tabular-nums')}
                    style={{ paddingLeft: `calc(20px + ${getCurrency().symbol.trim().length}ch)` }}
                  />
                </label>
                <label className="flex-1 min-w-0">
                  <span className="sr-only">Note</span>
                  <input value={d.note} onChange={(e) => change(d.key, { note: e.target.value })} placeholder="Note" className={FIELD} />
                </label>
                {drafts.length > 1 && (
                  <button type="button" aria-label={`Remove ${d.note || 'this expense'}`} onClick={() => setDrafts(drafts.filter((x) => x.key !== d.key))} className="w-9 h-12 -mr-1.5 flex items-center justify-center text-secondary shrink-0">
                    <X size={18} />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Select
                  value={d.categoryId}
                  onValueChange={(v) => {
                    if (!v) return
                    const type = suggestedType(byId.get(v as string), byId)
                    change(d.key, { categoryId: v as string, type: type ?? d.type, necessary: type === 'giving' ? true : d.necessary })
                  }}
                >
                  <SelectTrigger aria-label="Category" className={clsx(PICK, !d.categoryId && '!shadow-[inset_0_0_0_2px_#D18A4A]')}>
                    <SelectValue>{d.categoryId ? <span className="truncate">{byId.get(d.categoryId)?.name}</span> : 'Category?'}</SelectValue>
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false} className="min-w-[230px]">
                    {tree.flatMap(({ category: c, children }) => [
                      <SelectItem key={c.id} value={c.id} className={clsx(OPTION, 'font-semibold')}>{c.name}</SelectItem>,
                      ...children.map((k) => <SelectItem key={k.id} value={k.id} className={clsx(OPTION, '!pl-7')}>{k.name}</SelectItem>),
                    ])}
                  </SelectContent>
                </Select>

                <Select value={d.type} onValueChange={(v) => v && change(d.key, { type: v as ExpenseType })}>
                  <SelectTrigger aria-label="Type" className={clsx(PICK, d.categoryId && !d.type && '!shadow-[inset_0_0_0_2px_#D18A4A]')}>
                    <SelectValue>{d.type ? EXPENSE_TYPE_LABELS[d.type] : 'Type?'}</SelectValue>
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    {(Object.keys(EXPENSE_TYPE_LABELS) as ExpenseType[]).map((t) => <SelectItem key={t} value={t} className={OPTION}>{EXPENSE_TYPE_LABELS[t]}</SelectItem>)}
                  </SelectContent>
                </Select>

                <div className="[&>div>div]:!h-12 [&>div>div]:!rounded-2xl [&>div>div]:!bg-bg [&>div>div]:!px-4 [&>div>div]:!text-[15px]">
                  <DateField id={`say-date-${d.key}`} value={d.date} onChange={(date) => change(d.key, { date })} max={format(new Date(), 'yyyy-MM-dd')} long />
                </div>

                <PaidBy draft={d} onChange={(to) => change(d.key, to)} />
              </div>

              <div className="flex items-center justify-between gap-3 pl-1">
                <span className="text-secondary text-[14px]">Was it necessary?</span>
                <div role="group" aria-label="Was it necessary?" className="flex gap-1.5">
                  {[true, false].map((v) => (
                    <button
                      key={String(v)}
                      type="button"
                      aria-pressed={d.necessary === v}
                      onClick={() => change(d.key, { necessary: d.necessary === v ? undefined : v })}
                      className={clsx('h-10 px-5 rounded-full text-[14px] font-semibold transition-colors', d.necessary === v ? 'fp-action' : 'bg-bg text-white')}
                    >
                      {v ? 'Yes' : 'No'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
        {problem && <p role="alert" className="text-danger text-[14px] mt-3">{problem}</p>}
        {!ready && !problem && <p className="text-secondary text-[14px] mt-3">Pick what is marked in orange to save.</p>}
        <div className="flex gap-3 mt-5">
          <Button
            variant="secondary"
            onClick={() => {
              setDrafts(null)
              start()
            }}
          >
            Say it again
          </Button>
          <Button onClick={() => save()} disabled={!ready || busy}>
            {busy ? 'Saving…' : drafts.length > 1 ? `Save all ${drafts.length}` : 'Save'}
          </Button>
        </div>
      </>
    )

  return (
    <>
      <h2 className="text-white text-[21px] font-bold mb-1">{listening ? 'I’m listening…' : 'Say what you spent'}</h2>
      <p className="text-secondary text-[15px] leading-snug">“250 on groceries and 80 for auto yesterday, paid by UPI”</p>
      <div className="flex justify-center my-6">
        <button
          type="button"
          onClick={() => (listening ? session.current?.stop() : start())}
          disabled={!listening && !canListen()}
          aria-label={listening ? 'Stop listening' : 'Start listening'}
          className={clsx('relative w-[84px] h-[84px] rounded-full flex items-center justify-center active:scale-95 transition-transform disabled:bg-[#D6E2DA] disabled:text-[#7E8A83]', canListen() && 'fp-action')}
        >
          {listening && <span aria-hidden className="fp-listening absolute inset-0 rounded-full" />}
          {listening ? <Square size={26} fill="currentColor" /> : <Mic size={34} />}
        </button>
      </div>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setProblem('')
        }}
        onFocus={() => {
          // Typing instead: stop listening, or it would write over what is typed.
          session.current?.cancel()
          session.current = null
          setListening(false)
        }}
        rows={2}
        aria-label="What you spent"
        placeholder="Or type it here"
        className="w-full bg-[#fff] border-0 rounded-[18px] px-[18px] py-3.5 text-white text-[16px] leading-snug placeholder:text-tertiary outline-none resize-none focus:shadow-[inset_0_0_0_2px_#317352]"
      />
      {problem && <p role="status" className="text-white text-[14px] leading-snug mt-3">{problem}</p>}
      <div className="mt-4">
        <Button onClick={() => (listening ? session.current?.stop() : work(text))} disabled={!text.trim() || !categories}>
          Continue
        </Button>
      </div>
      <p className="text-tertiary text-[12px] leading-snug mt-4 text-center">Your browser turns your voice into words (Google in Chrome, Apple in Safari). We never record or keep the sound.</p>
    </>
  )
}

/** How it was paid, with the account when there is one: "UPI · HDFC". */
function PaidBy({ draft, onChange }: { draft: Draft; onChange: (to: Partial<Draft>) => void }) {
  const accounts = usePaymentAccounts()
  const expenses = useExpenses()
  const account = (accounts ?? []).find((a) => a.id === draft.accountId)
  const options = (Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).flatMap((m) => {
    const type = PAYMENT_METHOD_ACCOUNT_TYPE[m]
    const fitting = type ? (accounts ?? []).filter((a) => !a.archived && (a.type === type || (type === 'debit_card' && a.type === 'bank_account'))) : []
    return fitting.length ? fitting.map((a) => ({ value: `${m}|${a.id}`, label: `${PAYMENT_METHOD_LABELS[m]} · ${a.label}` })) : [{ value: `${m}|`, label: PAYMENT_METHOD_LABELS[m] }]
  })
  return (
    <Select
      value={`${draft.method}|${draft.accountId ?? ''}`}
      onValueChange={(v) => {
        if (!v) return
        const [method, id] = (v as string).split('|') as [PaymentMethod, string]
        onChange({ method, accountId: id || usualAccountFor(method, accounts ?? [], expenses ?? []) })
      }}
    >
      <SelectTrigger aria-label="Paid by" className={PICK}>
        <SelectValue>
          <span className="truncate">{PAYMENT_METHOD_LABELS[draft.method]}{account ? ` · ${account.label}` : ''}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} className="min-w-[230px]">
        {options.map((o) => <SelectItem key={o.value} value={o.value} className={OPTION}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
