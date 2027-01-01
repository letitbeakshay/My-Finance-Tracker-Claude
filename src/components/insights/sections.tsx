/**
 * The Analytics sections of the V2 boards (canvas: New: Analytics, sections; New: Savings, loans and cards).
 * They sit under the Analytics header and tabs; each loads its own data and only re-presents it.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { format, isSameMonth, parseISO } from 'date-fns'
import clsx from 'clsx'
import { ArrowDownLeft, Check, ChevronRight, CreditCard, FileUp, Pencil, Plus, Search, Share2, X } from 'lucide-react'
import {
  useAllCategories,
  useAllPaymentAccounts,
  useExpenses,
  useIncomes,
  useLoans,
  usePaymentAccounts,
  useReflections,
  useSavingsPlans,
  useSettings,
  useSplitEvents,
  useSplits,
} from '../../hooks/useLiveData'
import { formatCurrency } from '../../lib/currency'
import { categoryPath } from '../../lib/categoryTree'
import { earnedOnly, pendingReimbursements, personalOnly, reimbursableIds, waitingLine } from '../../lib/reimbursement'
import { pendingSplits } from '../../lib/splits'
import { openSplits } from '../../lib/splitNav'
import { buildReport, debtSummary, monthPlan } from '../../lib/stewardship'
import { VERSES, verseOfTheDay } from '../../lib/scripture'
import { loanStats } from '../../lib/loanMath'
import { kindMeta, planProgress, planWhere } from '../../lib/savings'
import { ACCOUNT_ICONS, UNASSIGNED_ICON } from '../../lib/dataIcons'
import { reflectionRepo, paymentAccountRepo, settingsRepo } from '../../db/repository'
import { PAYMENT_METHOD_LABELS } from '../../types'
import type { Expense, Income, PaymentAccount, SavingsPlan } from '../../types'
import { EmojiIcon } from '../ui/EmojiIcon'
import { ReceivedSheet } from '../stewardship/ReceivedSheet'
import { TransactionSheet } from './TransactionSheet'
import { IncomeSheet } from '../data/ManageSheets'
import { AddIncomeSheet } from '../data/AddIncomeSheet'
import { AddLoanSheet } from '../data/AddLoanSheet'
import { StatementImportSheet } from '../data/StatementImportSheet'
import { LoanDetailPage } from '../data/LoanDetailPage'
import { SavingsPlanSheet } from '../savings/SavingsPlanSheet'
import { NewPaymentAccountSheet } from '../settings/NewPaymentAccountSheet'
import { NecessaryCard } from './AnalyticsPages'
import { Btn, Card, DarkCard, GoalBar, GREEN, H2, Head, HeroBar, KindDisc, PALE, Seg } from './v2'
import { fill, tones } from '../../lib/tones'

const SHADOW = '0 1px 3px rgba(31,45,39,0.05)'
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)

/* ───────────────────────── Stewardship ───────────────────────── */

export function StewardSection({ month }: { month: Date }) {
  const expenses = useExpenses()
  const incomes = useIncomes()
  const loans = useLoans()
  const settings = useSettings()
  const reflections = useReflections()
  const categories = useAllCategories()
  const byId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  const plan = useMemo(
    () => (expenses && incomes && settings ? monthPlan(personalOnly(expenses, reimbursableIds(categories ?? [])), incomes, month, settings) : null),
    [expenses, incomes, settings, month, categories],
  )
  const debt = useMemo(() => debtSummary(loans ?? []), [loans])
  const [selected, setSelected] = useState<Expense | null>(null)
  if (!plan || !settings || !expenses) return null
  const monthId = format(month, 'yyyy-MM')
  const verse = verseOfTheDay()
  const live = Math.max(0, 100 - settings.givingPercent - settings.savingPercent)
  const rows = [
    { label: 'Give', amount: plan.given, pct: plan.givenPct, goal: settings.givingPercent },
    { label: 'Save', amount: plan.saved, pct: plan.savedPct, goal: settings.savingPercent },
    { label: 'Live', amount: plan.lived, pct: plan.livedPct, goal: live },
  ]
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <p className="text-[18px] font-medium text-white tracking-[-0.015em] leading-[1.45] text-pretty">{verse.text}</p>
        <p className="text-[14px] text-secondary">{verse.ref}</p>
      </div>

      <div className="fp-cols">
      <div className="fp-col">
      <Card gap={14} style={{ background: fill('#E9E5F8') }}>
        <Head title="First fruits" sub={`${settings.givingPercent}% of what I receive, given first`} />
        {plan.income > 0 ? (
          <>
            <p className="text-[34px] font-semibold leading-[1.05] tracking-[-0.045em] text-white tabular-nums">
              {formatCurrency(plan.given)}
              <span className="text-[15px] font-[450] tracking-[-0.01em] text-secondary ml-2">of {formatCurrency(plan.givingTarget)}</span>
            </p>
            <GoalBar height={10} pct={pct(plan.given, plan.givingTarget)} label={`${formatCurrency(plan.given)} given of ${formatCurrency(plan.givingTarget)}`} />
            <p className="text-[14px] font-medium text-white">
              {plan.givingRemaining <= 0 ? 'Given faithfully this month' : `${formatCurrency(plan.givingRemaining)} still to give this month`}
            </p>
          </>
        ) : (
          <p className="text-[15px] text-secondary">Record your income and your first fruits are set aside for God before anything else.</p>
        )}
      </Card>

      <Card gap={18}>
        <Head title="Give, save, live" sub="Give first, save second, live on the rest" />
        {plan.income > 0 ? (
          rows.map((r) => (
            <div key={r.label} className="flex flex-col gap-[5px]">
              <div className="flex items-center justify-between gap-3 text-[16px] font-semibold text-white">
                <span>{r.label}</span>
                <span className="tabular-nums">{formatCurrency(r.amount)}</span>
              </div>
              <GoalBar pct={r.pct} goal={r.goal} label={`${r.label}: ${r.pct} percent, goal ${r.goal} percent`} />
              <p className="text-[13px] text-secondary">{r.pct}% of income, goal {r.goal}%</p>
            </div>
          ))
        ) : (
          <p className="text-[15px] text-secondary">No income recorded for this month yet.</p>
        )}
      </Card>

      <Card gap={12} style={{ background: fill('#E6ECFB') }}>
        <Head title="Owe no one" sub="Loans I have borrowed" />
        {debt.owed <= 0 ? (
          <p className="text-[16px] font-medium text-accent-ink">No outstanding debt. Praise God.</p>
        ) : (
          <>
            <p className="text-[34px] font-semibold leading-[1.05] tracking-[-0.045em] text-white tabular-nums">
              {formatCurrency(debt.owed)}
              <span className="text-[15px] font-[450] tracking-[-0.01em] text-secondary ml-2">still owed</span>
            </p>
            <GoalBar height={10} pct={debt.paidPct} label={`${debt.paidPct} percent repaid`} />
            <p className="text-[14px] font-medium text-white">
              {debt.paidPct}% repaid, {debt.count} open {debt.count === 1 ? 'loan' : 'loans'}
            </p>
          </>
        )}
        <p className="text-[13px] text-secondary text-pretty">{`“${VERSES.oweNoOne.text}” ${VERSES.oweNoOne.ref}`}</p>
      </Card>

      </div>
      <div className="fp-col">
      <MyPlan givingPercent={settings.givingPercent} savingPercent={settings.savingPercent} pauseThreshold={settings.pauseThreshold} />

      <NecessaryCard expenses={expenses.filter((e) => e.date.startsWith(monthId))} categoryMap={byId} onSelect={setSelected} />

      <Accountability key={monthId} month={month} plan={plan} owed={debt.owed} saved={reflections?.find((r) => r.id === monthId)} />
      </div>
      </div>

      <TransactionSheet expense={selected} category={selected ? byId.get(selected.categoryId) : undefined} onClose={() => setSelected(null)} />
    </div>
  )
}

const FIELD = 'w-full h-[50px] rounded-[16px] bg-card px-4 text-[16px] text-white tabular-nums border border-border focus:border-accent-ink outline-none'

function MyPlan({ givingPercent, savingPercent, pauseThreshold }: { givingPercent: number; savingPercent: number; pauseThreshold: number }) {
  const [editing, setEditing] = useState(false)
  const [g, setG] = useState('')
  const [s, setS] = useState('')
  const [t, setT] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const gn = parseFloat(g)
  const sn = parseFloat(s)
  const valid = gn >= 0 && sn >= 0 && gn + sn <= 100
  async function save() {
    if (!valid) return
    setBusy(true)
    setError('')
    try {
      await settingsRepo.updatePlan({ givingPercent: gn, savingPercent: sn, pauseThreshold: parseFloat(t) || 0 })
      setEditing(false)
    } catch {
      setError('Could not save. Please check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }
  const row = (label: string, value: string) => (
    <div className="flex items-center justify-between gap-3 min-h-[34px] text-[15px]">
      <span className="text-secondary">{label}</span>
      <span className="font-semibold text-white tabular-nums">{value}</span>
    </div>
  )
  return (
    <section className="flex flex-col gap-3 fp-wide-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className={H2}>My plan</h2>
        {!editing && (
          <Btn
            tone="white"
            className="lg:!bg-[var(--f-edf3ef,#edf3ef)]"
            onClick={() => {
              setG(String(givingPercent))
              setS(String(savingPercent))
              setT(String(pauseThreshold))
              setError('')
              setEditing(true)
            }}
          >
            <Pencil size={16} /> Edit
          </Btn>
        )}
      </div>
      <p className="text-[14px] text-secondary text-pretty">10% is the traditional tithe. Set what you have purposed in your heart (2 Corinthians 9:7).</p>
      {editing ? (
        <div className="flex flex-col gap-4">
          {[
            ['Give first (%)', 'Tithe and offerings, of income received', g, setG],
            ['Save (%)', 'Set aside for the future', s, setS],
            ['Pause before wants over', 'Ask “have I counted the cost?” first. 0 turns it off', t, setT],
          ].map(([label, hint, value, set]) => (
            <label key={label as string} className="flex flex-col gap-1">
              <span className="text-[15px] font-semibold text-white">{label as string}</span>
              <span className="text-[13px] text-secondary">{hint as string}</span>
              <input inputMode="decimal" value={value as string} onChange={(e) => (set as (v: string) => void)(e.target.value.replace(/[^0-9.]/g, ''))} className={FIELD} />
            </label>
          ))}
          {error && <p className="text-[14px] text-danger">{error}</p>}
          {!valid && <p className="text-[14px] text-danger">Giving and saving together can’t pass 100%.</p>}
          <div className="flex gap-2">
            <Btn tone="white" size="lg" className="flex-1" onClick={() => setEditing(false)}>
              Cancel
            </Btn>
            <Btn size="lg" className="flex-1" onClick={save} disabled={!valid || busy}>
              Save
            </Btn>
          </div>
        </div>
      ) : (
        <div className="rounded-[22px] border border-dashed border-[var(--f-c9d3cd,#c9d3cd)] px-[18px] py-3">
          {row('Give first', `${givingPercent}%`)}
          {row('Save', `${savingPercent}%`)}
          {row('Pause before wants over', pauseThreshold > 0 ? formatCurrency(pauseThreshold) : 'Off')}
        </div>
      )}
    </section>
  )
}

const PROMPTS = [
  { key: 'gratitude', label: 'What am I grateful to God for this month?' },
  { key: 'improve', label: 'Where did I spend unwisely, and what will I change?' },
  { key: 'commitment', label: 'My commitment before the Lord for next month' },
] as const

function Accountability({ month, plan, owed, saved }: { month: Date; plan: NonNullable<ReturnType<typeof monthPlan>>; owed: number; saved?: { gratitude?: string; improve?: string; commitment?: string } }) {
  const [values, setValues] = useState({ gratitude: saved?.gratitude ?? '', improve: saved?.improve ?? '', commitment: saved?.commitment ?? '' })
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error' | 'copied'>('idle')
  async function save() {
    setStatus('saving')
    try {
      await reflectionRepo.save({ id: format(month, 'yyyy-MM'), ...values })
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }
  async function share() {
    const text = buildReport(month, plan, owed, values)
    try {
      if (navigator.share) await navigator.share({ title: `Stewardship report, ${format(month, 'MMMM yyyy')}`, text })
      else {
        await navigator.clipboard.writeText(text)
        setStatus('copied')
      }
    } catch {
      // The share sheet was closed.
    }
  }
  return (
    <section className="flex flex-col gap-4 fp-wide-card">
      <div className="flex flex-col gap-2">
        <h2 className={H2}>Monthly accountability</h2>
        <p className="text-[14px] text-secondary text-pretty">{`“${VERSES.faithful.text}” ${VERSES.faithful.ref}`}</p>
      </div>
      {PROMPTS.map((p) => (
        <label key={p.key} className="flex flex-col gap-2">
          <span className="text-[16px] font-semibold text-white">{p.label}</span>
          <textarea
            value={values[p.key]}
            onChange={(e) => {
              setValues({ ...values, [p.key]: e.target.value })
              setStatus('idle')
            }}
            className="w-full min-h-[86px] rounded-[22px] bg-card lg:bg-bg px-4 py-3 text-[16px] text-white resize-y outline-none border border-transparent focus:border-accent-ink"
          />
        </label>
      ))}
      {status === 'error' && <p className="text-[14px] text-danger">Could not save. Please check your connection and try again.</p>}
      <div className="flex gap-2">
        <Btn tone="white" size="lg" className="flex-1 lg:!bg-[var(--f-edf3ef,#edf3ef)]" onClick={share}>
          <Share2 size={18} /> {status === 'copied' ? 'Copied' : 'Share report'}
        </Btn>
        <Btn size="lg" className="flex-1" onClick={save} disabled={status === 'saving'}>
          {status === 'saved' ? 'Saved' : 'Save'}
        </Btn>
      </div>
    </section>
  )
}

/* ───────────────────────── Reimbursements ───────────────────────── */

export function ReimbSection() {
  const expenses = useExpenses()
  const categories = useAllCategories()
  const accounts = usePaymentAccounts()
  const [receiving, setReceiving] = useState<Expense | null>(null)
  const byId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  const ids = useMemo(() => reimbursableIds(categories ?? []), [categories])
  const pending = useMemo(() => pendingReimbursements(expenses ?? [], ids).sort((a, b) => (a.date < b.date ? 1 : -1)), [expenses, ids])
  const splits = useSplits()
  const events = useSplitEvents()
  const owed = useMemo(() => (splits && events ? pendingSplits(splits, events, new Set(pending.map((e) => e.id))) : []), [splits, events, pending])
  if (!expenses) return null
  const total = [...pending, ...owed].reduce((s, e) => s + e.amount, 0)
  return (
    <div className={pending.length + owed.length > 0 ? 'fp-cols' : 'flex flex-col gap-7'}>
      <div className="fp-col">
      <DarkCard gap={8}>
        <p className="text-[15px]" style={{ color: PALE }}>Awaiting reimbursement</p>
        <p className="text-[56px] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">{formatCurrency(total)}</p>
        <p className="text-[15px]" style={{ color: PALE }}>
          {waitingLine(pending.length, owed.length)}
        </p>
      </DarkCard>
      {ids.size === 0 && owed.length === 0 && <p className="text-[15px] text-secondary text-pretty">Mark a category as reimbursable in Settings, Categories, and what you spend there waits here until it is paid back.</p>}
      </div>
      {pending.length + owed.length > 0 && <div className="fp-col">
      {pending.map((e) => (
        <section key={e.id} className="bg-card rounded-[22px] px-[18px] py-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-[1px] min-w-0">
              <p className="text-[16px] font-semibold text-white truncate">{e.notes || categoryPath(byId.get(e.categoryId), byId)}</p>
              <p className="text-[13px] text-secondary">{format(parseISO(e.date), 'd MMM')}</p>
            </div>
            <p className="text-[16px] font-semibold text-white tabular-nums shrink-0">{formatCurrency(e.amount)}</p>
          </div>
          <Btn size="lg" onClick={() => setReceiving(e)}>
            Mark received
          </Btn>
        </section>
      ))}
      {owed.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className={H2}>Split with friends</h2>
          {owed.map(({ split, amount, people }) => (
            <button key={split.id} type="button" onClick={() => openSplits({ splitId: split.id })} className="bg-card rounded-[22px] px-[18px] py-4 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform">
              <span className="flex flex-col gap-[1px] min-w-0 flex-1">
                <span className="text-[16px] font-semibold text-white truncate">{split.title}</span>
                <span className="text-[13px] text-secondary">{format(parseISO(split.date), 'd MMM')}, {people} {people === 1 ? 'person' : 'people'} still to pay</span>
              </span>
              <span className="text-[16px] font-semibold text-white tabular-nums shrink-0">{formatCurrency(amount)}</span>
              <ChevronRight size={18} className="text-secondary shrink-0" />
            </button>
          ))}
        </section>
      )}
      </div>}
      <ReceivedSheet expense={receiving} bankAccounts={(accounts ?? []).filter((a) => a.type === 'bank_account')} onClose={() => setReceiving(null)} />
    </div>
  )
}

/* ───────────────────────── Transactions, Income, Expenses ───────────────────────── */

type Row = { key: string; kind: 'expense' | 'income'; date: string; createdAt: number; expense?: Expense; income?: Income; name: string; sub: string; amount: number; tick?: boolean | null }

function SearchRow({ value, onChange, onImport }: { value: string; onChange: (v: string) => void; onImport: () => void }) {
  return (
    <div className="flex gap-2">
      <label className="flex items-center gap-2.5 h-[50px] px-[18px] rounded-[25px] bg-card flex-1 min-w-0">
        <Search size={19} className="text-secondary shrink-0" />
        <input aria-label="Search" placeholder="Search" value={value} onChange={(e) => onChange(e.target.value)} className="flex-1 min-w-0 bg-transparent outline-none text-[15px] text-white placeholder:text-[var(--i-66706a,#66706a)]" />
        {value && (
          <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="text-secondary">
            <X size={17} />
          </button>
        )}
      </label>
      <Btn tone="white" size="lg" className="!text-[15px] !px-[18px]" onClick={onImport}>
        <FileUp size={18} /> Import
      </Btn>
    </div>
  )
}

/** Transactions (all, expenses or income) for the month, newest day first. */
export function TxnsSection({ month, kind }: { month: Date; kind: 'all' | 'expense' | 'income' }) {
  const expenses = useExpenses()
  const incomes = useIncomes()
  const categories = useAllCategories()
  const accounts = useAllPaymentAccounts()
  const settings = useSettings()
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all')
  const [q, setQ] = useState('')
  const [importing, setImporting] = useState(false)
  const [adding, setAdding] = useState(false)
  const [selExpense, setSelExpense] = useState<Expense | null>(null)
  const [selIncome, setSelIncome] = useState<Income | null>(null)
  const byId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  const accountMap = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a])), [accounts])
  const reimbursable = useMemo(() => reimbursableIds(categories ?? []), [categories])
  const show = kind === 'all' ? filter : kind

  const monthExpenses = useMemo(() => (expenses ?? []).filter((e) => isSameMonth(parseISO(e.date), month)), [expenses, month])
  const monthIncomes = useMemo(() => (incomes ?? []).filter((i) => isSameMonth(parseISO(i.date), month)), [incomes, month])

  const rows = useMemo(() => {
    const out: Row[] = []
    const label = (accountId: string | null | undefined, fallback?: string) => (accountId && accountMap.get(accountId)?.label) || fallback
    if (show !== 'income')
      for (const e of monthExpenses) {
        const c = byId.get(e.categoryId)
        out.push({ key: `e:${e.id}`, kind: 'expense', date: e.date, createdAt: e.createdAt, expense: e, name: c?.name ?? 'Expense', sub: [label(e.accountId, PAYMENT_METHOD_LABELS[e.paymentMethod]), e.notes].filter(Boolean).join(', '), amount: e.amount, tick: e.pleasesGod })
      }
    if (show !== 'expense')
      for (const i of monthIncomes) out.push({ key: `i:${i.id}`, kind: 'income', date: i.date, createdAt: i.createdAt, income: i, name: i.source, sub: [label(i.accountId), i.notes].filter(Boolean).join(', '), amount: i.amount })
    const s = q.trim().toLowerCase()
    return out
      .filter((r) => !s || `${r.name} ${r.sub} ${r.amount}`.toLowerCase().includes(s))
      .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
  }, [show, monthExpenses, monthIncomes, byId, accountMap, q])

  const days = useMemo(() => {
    const map = new Map<string, Row[]>()
    for (const r of rows) map.set(r.date, [...(map.get(r.date) ?? []), r])
    return [...map.entries()]
  }, [rows])

  if (!expenses || !incomes) return null

  return (
    <div className="flex flex-col gap-7 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 lg:items-start">
      {/* Beside the list on computers, above it on phones. */}
      <aside className={clsx('flex-col gap-4 min-w-0 lg:order-2 lg:sticky lg:top-6', kind === 'all' ? 'hidden lg:flex' : 'flex')}>
      {kind === 'all' && <MonthTotals month={month} income={earnedOnly(monthIncomes)} expenses={personalOnly(monthExpenses, reimbursable)} />}
      {kind === 'income' && <IncomeCard month={month} incomes={earnedOnly(monthIncomes)} />}
      {kind === 'expense' && <ExpenseCard month={month} expenses={monthExpenses} reimbursable={reimbursable} />}
      {kind === 'income' && (
        <Btn size="lg" className="hidden! lg:flex!" onClick={() => setAdding(true)}>
          <Plus size={18} /> Add income
        </Btn>
      )}
      </aside>

      <div className="fp-col">
      <div className="flex flex-col gap-2.5">
        <SearchRow value={q} onChange={setQ} onImport={() => setImporting(true)} />
        {kind === 'all' && (
          <Seg
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              ['all', 'All'],
              ['expense', 'Expenses'],
              ['income', 'Income'],
            ]}
          />
        )}
      </div>

      {days.length === 0 ? (
        <p className="text-[15px] text-secondary text-center py-6">{q ? 'No matching transactions.' : kind === 'income' ? 'No income recorded this month.' : 'Nothing recorded this month yet.'}</p>
      ) : (
        days.map(([date, list]) => (
          <section key={date} className="flex flex-col -mt-2 lg:mt-0 fp-wide-card">
            <p className="text-[14px] font-medium text-secondary pb-[2px]">{format(parseISO(date), 'd MMMM')}</p>
            {list.map((r) => (
              <button key={r.key} type="button" onClick={() => (r.expense ? setSelExpense(r.expense) : setSelIncome(r.income ?? null))} className="fp-row w-full flex items-center gap-3 min-h-[60px] text-left active:opacity-80 transition-opacity">
                {r.kind === 'expense' ? (
                  <KindDisc category={byId.get(r.expense!.categoryId)} byId={byId} />
                ) : (
                  <span className="w-[42px] h-[42px] rounded-full bg-[var(--f-e3efe8,#e3efe8)] text-accent-ink flex items-center justify-center shrink-0">
                    <ArrowDownLeft size={19} />
                  </span>
                )}
                <span className="flex flex-col gap-[1px] flex-1 min-w-0">
                  <span className="flex items-center gap-[5px] min-w-0">
                    <span className="text-[15px] font-[550] text-white truncate">{r.name}</span>
                    {r.tick === true && <Check size={15} strokeWidth={2.4} className="text-accent-ink shrink-0" aria-label="Necessary" />}
                    {r.tick === false && <X size={15} strokeWidth={2.4} className="text-danger shrink-0" aria-label="Not necessary" />}
                  </span>
                  {r.sub && <span className="text-[13px] text-secondary truncate">{r.sub}</span>}
                </span>
                <span className={clsx('text-[15px] font-semibold tabular-nums whitespace-nowrap', r.kind === 'income' ? 'text-accent-ink' : 'text-white')}>
                  {r.kind === 'income' ? '+' : '−'}
                  {formatCurrency(r.amount)}
                </span>
              </button>
            ))}
          </section>
        ))
      )}

      {kind === 'income' && (
        <Btn size="lg" className="lg:hidden!" onClick={() => setAdding(true)}>
          Add income
        </Btn>
      )}
      </div>

      <TransactionSheet expense={selExpense} category={selExpense ? byId.get(selExpense.categoryId) : undefined} account={selExpense?.accountId ? accountMap.get(selExpense.accountId) : undefined} onClose={() => setSelExpense(null)} />
      <IncomeSheet income={selIncome} onClose={() => setSelIncome(null)} />
      <AddIncomeSheet open={adding} onClose={() => setAdding(false)} bankAccounts={(accounts ?? []).filter((a) => a.type === 'bank_account' && !a.archived)} givingPercent={settings?.givingPercent ?? 10} />
      {importing && <StatementImportSheet open onClose={() => setImporting(false)} />}
    </div>
  )
}

/** Computers only, beside the list of all transactions: what came in, what went out and what is left. */
function MonthTotals({ month, income, expenses }: { month: Date; income: Income[]; expenses: Expense[] }) {
  const came = income.reduce((s, i) => s + i.amount, 0)
  const went = expenses.reduce((s, e) => s + e.amount, 0)
  const left = came - went
  return (
    <DarkCard gap={14}>
      <div className="flex flex-col gap-1.5">
        <p className="text-[15px]" style={{ color: PALE }}>{left < 0 ? 'Spent more than came in' : 'Left'} in {format(month, 'MMMM')}</p>
        <p className="text-[42px] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">{formatCurrency(Math.abs(left))}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {([['Income', came], ['Spent', went]] as const).map(([label, v]) => (
          <div key={label} className="flex flex-col gap-[2px] min-w-0">
            <span className="text-[14px]" style={{ color: PALE }}>{label}</span>
            <span className="text-[18px] font-semibold text-[#fff] tabular-nums truncate">{formatCurrency(v)}</span>
          </div>
        ))}
      </div>
    </DarkCard>
  )
}

function SplitLegend({ parts }: { parts: { label: string; value: number; color: string; ring?: boolean }[] }) {
  return (
    <div className="relative grid grid-cols-3 gap-2">
      {parts.map((p) => (
        <div key={p.label} className="flex flex-col gap-[2px] min-w-0">
          <span className="flex items-center gap-1.5 text-[13px] whitespace-nowrap" style={{ color: PALE }}>
            <span className="w-2 h-2 rounded-full shrink-0 box-border" style={p.ring ? { border: `1.5px solid ${PALE}` } : { background: p.color }} />
            <span>{p.label}</span>
          </span>
          <span className="text-[15px] font-semibold text-[#fff] tabular-nums">{formatCurrency(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

function ThinSplit({ parts, label }: { parts: { value: number; color: string }[]; label: string }) {
  const shown = parts.filter((p) => p.value > 0)
  const total = shown.reduce((s, p) => s + p.value, 0)
  return (
    <div role="img" aria-label={label} className="relative flex gap-[3px] h-2.5">
      {shown.length === 0 && <span className="flex-1 rounded-[5px] bg-[rgba(255,255,255,0.2)]" />}
      {shown.map((p, i) => (
        <span key={i} className="rounded-[5px] min-w-1.5" style={{ flex: `${p.value / total} 1 0`, background: p.color }} />
      ))}
    </div>
  )
}

function Pill({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center h-[26px] px-2.5 rounded-[13px] bg-[rgba(255,255,255,0.14)] text-[#fff] text-[13px] font-medium whitespace-nowrap">{children}</span>
}

function IncomeCard({ month, incomes }: { month: Date; incomes: Income[] }) {
  const total = incomes.reduce((s, i) => s + i.amount, 0)
  const bySource = new Map<string, number>()
  for (const i of incomes) bySource.set(i.source, (bySource.get(i.source) ?? 0) + i.amount)
  const sorted = [...bySource.entries()].sort((a, b) => b[1] - a[1])
  const top = sorted.length > 3 ? [...sorted.slice(0, 2), ['Others', sorted.slice(2).reduce((s, [, v]) => s + v, 0)] as [string, number]] : sorted
  const colors = ['#FFFFFF', '#F2C38B', '#8FD3B0']
  const parts = top.map(([label, value], k) => ({ label, value, color: colors[k] }))
  return (
    <DarkCard gap={16}>
      <div className="relative flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[15px]" style={{ color: PALE }}>Received in {format(month, 'MMMM')}</p>
          <Pill>
            {incomes.length} {incomes.length === 1 ? 'payment' : 'payments'}
          </Pill>
        </div>
        <p className="text-[52px] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">{formatCurrency(total)}</p>
      </div>
      <ThinSplit parts={parts} label={parts.map((p) => `${p.label} ${pct(p.value, total)} percent`).join(', ') || 'No income yet'} />
      {parts.length > 0 && <SplitLegend parts={parts} />}
    </DarkCard>
  )
}

function ExpenseCard({ month, expenses, reimbursable }: { month: Date; expenses: Expense[]; reimbursable: Set<string> }) {
  const own = personalOnly(expenses, reimbursable)
  const total = own.reduce((s, e) => s + e.amount, 0)
  const yes = own.filter((e) => e.pleasesGod !== false).reduce((s, e) => s + e.amount, 0)
  const no = own.filter((e) => e.pleasesGod === false).reduce((s, e) => s + e.amount, 0)
  const back = expenses.filter((e) => reimbursable.has(e.categoryId)).reduce((s, e) => s + e.amount, 0)
  return (
    <DarkCard gap={16}>
      <div className="relative flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[15px]" style={{ color: PALE }}>Spent in {format(month, 'MMMM')}</p>
          <Pill>
            {own.length} {own.length === 1 ? 'expense' : 'expenses'}
          </Pill>
        </div>
        <p className="text-[52px] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">{formatCurrency(total)}</p>
      </div>
      <ThinSplit parts={[{ value: yes, color: '#FFFFFF' }, { value: no, color: '#F2C38B' }]} label={`Necessary ${pct(yes, total)} percent, not necessary ${pct(no, total)} percent`} />
      <SplitLegend
        parts={[
          { label: 'Necessary', value: yes, color: '#FFFFFF' },
          { label: 'Not necessary', value: no, color: '#F2C38B' },
          { label: 'Paid back', value: back, color: 'transparent', ring: true },
        ]}
      />
    </DarkCard>
  )
}

/* ───────────────────────── Savings ───────────────────────── */

const KIND_TINT: Record<string, { tint: string; ink: string }> = {
  emergency: tones({ tint: '#E3EFE8', ink: '#317352' }),
  rd: tones({ tint: '#F5EEDD', ink: '#8A6414' }),
  fd: tones({ tint: '#E8EDFA', ink: '#4263B5' }),
  sip: tones({ tint: '#E9E6F7', ink: '#5E4FB0' }),
}

export function SavingsSection({ month }: { month: Date }) {
  const plans = useSavingsPlans()
  const expenses = useExpenses()
  const accounts = usePaymentAccounts()
  const [editing, setEditing] = useState<SavingsPlan | null>(null)
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const accountLabel = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a.label])), [accounts])
  const rows = useMemo(() => (plans ?? []).map((plan) => ({ plan, p: planProgress(plan, expenses ?? [], month) })), [plans, expenses, month])
  if (!plans || !expenses) return null
  const total = rows.reduce((s, r) => s + r.p.saved, 0)
  const target = rows.reduce((s, r) => s + (r.plan.target ?? 0), 0)
  const thisMonth = rows.reduce((s, r) => s + r.p.thisMonth, 0)
  const planned = rows.reduce((s, r) => s + (r.plan.monthly ?? 0), 0)
  const unmapped = expenses.filter((e) => e.type === 'savings' && !e.savingsPlanId)
  const open = rows.find((r) => r.plan.id === openId)
  const where = (plan: SavingsPlan) => planWhere(plan, plan.accountId ? accountLabel.get(plan.accountId) : undefined)

  if (open) {
    const { plan, p } = open
    const facts = [
      ['Where it is kept', where(plan) || 'Not set'],
      ['Saved this month', formatCurrency(p.thisMonth)],
      plan.monthly ? ['Planned a month', formatCurrency(plan.monthly)] : null,
      plan.interestRate != null ? ['Interest', `${plan.interestRate}% a year`] : null,
      plan.maturityDate ? ['Matures', format(parseISO(plan.maturityDate), 'd MMM yyyy')] : null,
      p.neededPerMonth ? ['Needed a month to reach it', formatCurrency(p.neededPerMonth)] : null,
      plan.opening > 0 ? ['Already saved at start', formatCurrency(plan.opening)] : null,
    ].filter(Boolean) as [string, string][]
    return (
      <div className="flex flex-col gap-6">
        <button type="button" onClick={() => setOpenId(null)} className="self-start flex items-center gap-1 h-11 -ml-1 text-[15px] font-medium text-white">
          <ChevronRight size={18} className="rotate-180" /> Savings
        </button>
        <div className="fp-cols gap-6!">
        <div className="fp-col gap-6!">
        <DarkCard>
          <div className="flex items-start justify-between gap-3">
            <p className="text-[15px]" style={{ color: PALE }}>{kindMeta(plan.kind).label}</p>
            <button type="button" onClick={() => setEditing(plan)} className="h-9 px-3.5 rounded-full bg-[rgba(255,255,255,0.14)] text-[#fff] text-[14px] font-semibold flex items-center gap-1.5">
              <Pencil size={14} /> Edit
            </button>
          </div>
          <p className="text-[22px] font-semibold text-[#fff] -mt-1">{plan.name}</p>
          <p className="text-[42px] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">
            {formatCurrency(p.saved)}
            {plan.target ? <span className="text-[16px] font-normal tracking-normal ml-2" style={{ color: PALE }}>of {formatCurrency(plan.target)}</span> : null}
          </p>
          {p.pct !== null && <HeroBar pct={p.pct} label={`${Math.round(p.pct)} percent of goal`} />}
          {p.pct !== null && (
            <div className="flex items-center justify-between gap-3 text-[15px]">
              <span className="font-semibold text-[#fff]">{Math.round(p.pct)}% there</span>
              <span style={{ color: PALE }}>{formatCurrency(p.remaining ?? 0)} to go</span>
            </div>
          )}
        </DarkCard>
        <div className="rounded-[22px] border border-dashed border-[var(--f-c9d3cd,#c9d3cd)] px-[18px] py-3">
          {facts.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3 min-h-[34px] text-[15px]">
              <span className="text-secondary">{k}</span>
              <span className="font-semibold text-white text-right">{v}</span>
            </div>
          ))}
        </div>
        {plan.notes && <p className="text-[14px] text-secondary">{plan.notes}</p>}
        </div>
        <section className="flex flex-col fp-wide-card">
          <h2 className={H2}>
            {p.contributions.length} {p.contributions.length === 1 ? 'deposit' : 'deposits'}
          </h2>
          {p.contributions.length === 0 ? (
            <p className="text-[15px] text-secondary py-4">Nothing saved here yet. When you add an expense as Savings, choose this plan.</p>
          ) : (
            p.contributions.map((e) => (
              <div key={e.id} className="flex items-center gap-3 min-h-[60px]">
                <span className="flex flex-col gap-[1px] flex-1 min-w-0">
                  <span className="text-[15px] font-[550] text-white truncate">{e.notes || 'Savings'}</span>
                  <span className="text-[13px] text-secondary">{format(parseISO(e.date), 'd MMM yyyy')}</span>
                </span>
                <span className="text-[15px] font-semibold text-accent-ink tabular-nums">+{formatCurrency(e.amount)}</span>
              </div>
            ))
          )}
        </section>
        </div>
        <SavingsPlanSheet open={!!editing} plan={editing} onClose={() => setEditing(null)} onSaved={(pl) => !pl && setOpenId(null)} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-7">
      <DarkCard>
        <p className="text-[15px]" style={{ color: PALE }}>Total saved</p>
        <div className="flex items-end gap-2 flex-wrap">
          <p className="text-[42px] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">{formatCurrency(total)}</p>
          {target > 0 && <p className="text-[16px] pb-[3px] whitespace-nowrap" style={{ color: PALE }}>of {formatCurrency(target)}</p>}
        </div>
        {target > 0 && <HeroBar pct={pct(total, target)} label={`${pct(total, target)} percent of goal`} />}
        <div className="flex items-center justify-between gap-3 flex-wrap text-[15px]">
          {target > 0 && <span className="font-semibold text-[#fff]">{pct(total, target)}% there</span>}
          <span style={{ color: PALE }}>{planned > 0 ? `${formatCurrency(thisMonth)} of ${formatCurrency(planned)} this month` : `${formatCurrency(thisMonth)} this month`}</span>
        </div>
      </DarkCard>

      <section className="flex flex-col gap-3">
        <Head
          title="Savings plans"
          sub="FD, RD, SIP, emergency fund and more"
          action={
            <Btn onClick={() => setAdding(true)}>
              New plan
            </Btn>
          }
        />
        {rows.length === 0 && (
          <p className="text-[15px] text-secondary text-pretty">No plans yet. Add one for each place you save (an emergency fund, an RD, a mutual fund SIP…), then choose it when you add an expense as Savings.</p>
        )}
        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-4">
        {rows.map(({ plan, p }) => {
          const tone = KIND_TINT[plan.kind] ?? KIND_TINT.emergency
          return (
            <button key={plan.id} type="button" onClick={() => setOpenId(plan.id)} className="flex flex-col gap-2.5 p-[18px] rounded-[22px] text-left active:scale-[0.99] transition-transform" style={{ background: fill('#E1F0E7'), boxShadow: SHADOW }}>
              <span className="flex items-center gap-3">
                <span className="w-[42px] h-[42px] rounded-full flex items-center justify-center shrink-0" style={{ background: tone.tint, color: tone.ink }}>
                  <EmojiIcon emoji={kindMeta(plan.kind).icon} size={19} />
                </span>
                <span className="flex flex-col gap-[1px] flex-1 min-w-0">
                  <span className="text-[16px] font-semibold text-white truncate">{plan.name}</span>
                  <span className="text-[13px] text-secondary">{[plan.name === kindMeta(plan.kind).label ? null : kindMeta(plan.kind).label, where(plan)].filter(Boolean).join(', ') || kindMeta(plan.kind).label}</span>
                </span>
                <span className="text-[17px] font-semibold text-white tabular-nums shrink-0">{formatCurrency(p.saved)}</span>
              </span>
              {p.pct !== null && (
                <>
                  <GoalBar height={10} pct={p.pct} label={`${plan.name} ${Math.round(p.pct)} percent saved`} />
                  <span className="flex items-center justify-between gap-3 text-[13px] text-secondary">
                    <span>
                      {Math.round(p.pct)}% of {formatCurrency(plan.target!)}
                    </span>
                    <span>{formatCurrency(p.thisMonth)} this month</span>
                  </span>
                </>
              )}
            </button>
          )
        })}
        </div>
      </section>

      {unmapped.length > 0 && (
        <p className="text-[13px] text-secondary">
          {unmapped.length} savings {unmapped.length === 1 ? 'expense is' : 'expenses are'} not linked to a plan ({formatCurrency(unmapped.reduce((s, e) => s + e.amount, 0))}). Open Expenses, pick one and choose its plan.
        </p>
      )}
      <p className="text-[13px] text-secondary text-pretty">{`“${VERSES.wiseSaves.text}” ${VERSES.wiseSaves.ref}`}</p>
      <SavingsPlanSheet open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}

/* ───────────────────────── Loans ───────────────────────── */

export function LoansSection() {
  const loans = useLoans()
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const rows = useMemo(() => (loans ?? []).map((loan) => ({ loan, stats: loanStats(loan) })), [loans])
  if (!loans) return null
  const selected = loans.find((l) => l.id === openId)
  if (selected) return <LoanDetailPage loan={selected} onBack={() => setOpenId(null)} />

  // Snowball: the smallest balance is cleared first, so it comes first; closed loans go last.
  const open = rows.filter((r) => !r.loan.closed && r.loan.kind === 'borrowed').sort((a, b) => a.stats.outstanding - b.stats.outstanding)
  const rest = rows.filter((r) => !open.includes(r)).sort((a, b) => Number(a.loan.closed) - Number(b.loan.closed))
  const sorted = [...open, ...rest]
  const first = open[0]
  const owed = open.reduce((s, r) => s + r.stats.outstanding, 0)
  const principal = open.reduce((s, r) => s + r.loan.principal, 0)
  const repaid = principal > 0 ? pct(principal - owed, principal) : 0
  const monthly = open.reduce((s, r) => s + r.stats.emi, 0)
  const interestLeft = open.reduce((s, r) => s + (r.stats.remainingInterest ?? 0), 0)
  const clears = open.map((r) => r.stats.payoffDate).filter((d): d is string => !!d).sort().at(-1)
  const dearest = [...open].filter((r) => (r.loan.interestRate ?? 0) > 0).sort((a, b) => (b.loan.interestRate ?? 0) - (a.loan.interestRate ?? 0))[0]
  const tips = [
    first && first.stats.emi > 0
      ? `Pay the minimum on every loan, and put every spare rupee on ${first.loan.name}. When it is cleared, add its ${formatCurrency(Math.round(first.stats.emi))} a month to the next one. This is the snowball, and each win keeps you going.`
      : 'Pay the minimum on every loan and put every spare rupee on the smallest one. When it is cleared, roll its EMI into the next.',
    dearest && (dearest.loan.interestRate ?? 0) >= 15
      ? `${dearest.loan.name} costs you ${dearest.loan.interestRate}% a year, the most of all. If you can, pay a little extra there too, or close it early: a card EMI usually charges a small foreclosure fee, so ask the bank first.`
      : 'Ask each lender what it costs to close early. A small fee is often far less than the interest you save.',
    'Give the first part to God and keep to your plan; then send every bonus, refund, gift or one-off income straight to the loan before it gets spent.',
    'Do not take new EMIs or card balances while you are paying these off. Each new one pushes your debt-free day further away.',
    'Trim the “want” spending you do not miss (eating out, shopping) and add that amount to the loan each month. Even a small, steady extra shortens the loan by months.',
    'Keep a small emergency fund so a surprise bill does not push you back onto a card.',
  ]

  return (
    <div className={open.length > 0 ? 'fp-cols' : 'flex flex-col gap-7'}>
      <div className="fp-col">
      <DarkCard>
        <p className="text-[15px]" style={{ color: PALE }}>Still owed</p>
        <p className="text-[52px] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">{formatCurrency(Math.round(owed))}</p>
        {open.length > 0 && <HeroBar pct={repaid} label={`${repaid} percent repaid`} />}
        <div className="flex items-center justify-between gap-3 flex-wrap text-[15px]">
          <span className="font-semibold text-[#fff]">{open.length > 0 ? `${repaid}% repaid` : 'No debt. Praise God.'}</span>
          {clears && <span style={{ color: PALE }}>Debt-free by {format(parseISO(clears), 'MMM yyyy')}</span>}
        </div>
      </DarkCard>

      <section className="flex flex-col gap-4">
        <Head title="Loans" sub={open.length > 1 ? 'Smallest balance first' : undefined} action={<Btn onClick={() => setAdding(true)}>Add loan</Btn>} />
        {sorted.length === 0 && <p className="text-[15px] text-secondary">No loans tracked yet.</p>}
        {first && open.length > 1 && first.stats.emi > 0 && (
          <div className="bg-card rounded-[16px] px-4 py-3.5">
            <p className="text-[15px] font-semibold text-white">
              Clear {first.loan.name} first{first.stats.payoffDate ? `, by ${format(parseISO(first.stats.payoffDate), 'MMM yyyy')}` : ''}
            </p>
            <p className="text-[14px] text-secondary">Then roll its {formatCurrency(Math.round(first.stats.emi))} EMI into the next loan.</p>
          </div>
        )}
        {sorted.map(({ loan, stats }) => {
          const paid = loan.principal > 0 ? Math.min(100, (stats.principalPaid / loan.principal) * 100) : 0
          const meta = loan.closed
            ? 'Closed'
            : loan.kind === 'lent'
              ? 'Owed to you'
              : [loan.emi ? `EMI ${formatCurrency(loan.emi)}` : null, loan.nextDueDate ? `due ${format(parseISO(loan.nextDueDate), 'd MMM')}` : null, stats.remainingEmis != null ? `${stats.remainingEmis} left` : null].filter(Boolean).join(', ')
          return (
            <button key={loan.id} type="button" onClick={() => setOpenId(loan.id)} className={clsx('flex flex-col gap-1.5 bg-card rounded-[22px] px-4 py-3.5 text-left active:scale-[0.99] transition-transform', loan.closed && 'opacity-60')} style={{ boxShadow: SHADOW }}>
              <span className="flex items-center justify-between gap-3 text-[16px] font-semibold text-white">
                <span className="truncate">{loan.name}</span>
                <span className="tabular-nums shrink-0">{formatCurrency(Math.round(stats.outstanding))}</span>
              </span>
              <GoalBar pct={paid} label={`${loan.name}: ${Math.round(paid)} percent repaid`} />
              {meta && <span className="text-[13px] text-secondary">{meta}</span>}
            </button>
          )
        })}
      </section>
      </div>

      {open.length > 0 && (
        <div className="fp-col">
          <Card gap={12} style={{ background: fill('#E6ECFB') }}>
            <h2 className={H2}>Becoming debt-free</h2>
            <p className="text-[15px] leading-[1.5] text-[var(--i-3a4741,#3a4741)] text-pretty">Scripture warns us about debt and calls us to pay what we owe. This is not about shame: it is about being free to give, serve and trust God with your whole income.</p>
            {[VERSES.oweNoOne, VERSES.borrower].map((v) => (
              <p key={v.ref} className="text-[13px] text-secondary text-pretty">{`“${v.text}” ${v.ref}`}</p>
            ))}
          </Card>
          <div className="rounded-[22px] border border-dashed border-[var(--f-c9d3cd,#c9d3cd)] px-[18px] py-3">
            {[
              ['Still owed', formatCurrency(Math.round(owed))],
              ['EMIs each month', formatCurrency(Math.round(monthly))],
              ['Interest still to pay', formatCurrency(Math.round(interestLeft))],
              ['Debt-free by', clears ? format(parseISO(clears), 'MMM yyyy') : '—'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 min-h-[35px] text-[15px]">
                <span className="text-secondary">{k}</span>
                <span className="font-semibold text-white tabular-nums">{v}</span>
              </div>
            ))}
          </div>
          <section className="flex flex-col gap-3 fp-wide-card">
            <h2 className={H2}>Ways to close them sooner</h2>
            <ol className="flex flex-col gap-3">
              {tips.map((t, i) => (
                <li key={i} className="flex gap-4 text-[15px] leading-[1.5] text-white">
                  <span className="font-semibold w-3 shrink-0">{i + 1}</span>
                  <span className="text-pretty">{t}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
      <AddLoanSheet open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}

/* ───────────────────────── Cards and accounts ───────────────────────── */

const CARD_BG = [
  '#275542',
  '#4F5D86',
  '#705384',
  '#845746',
]
const ACCOUNT_TONE: Record<string, { tint: string; ink: string }> = {
  credit_card: tones({ tint: '#E3EFE8', ink: '#317352' }),
  debit_card: tones({ tint: '#E3EFE8', ink: '#317352' }),
  bank_account: tones({ tint: '#E8EDFA', ink: '#4263B5' }),
}

export function CardsSection({ month }: { month: Date }) {
  const accounts = useAllPaymentAccounts()
  const expenses = useExpenses()
  const incomes = useIncomes()
  const [editing, setEditing] = useState<PaymentAccount | null>(null)
  const [adding, setAdding] = useState(false)
  const [card, setCard] = useState(0)
  const monthExpenses = useMemo(() => (expenses ?? []).filter((e) => isSameMonth(parseISO(e.date), month)), [expenses, month])
  const monthIncomes = useMemo(() => (incomes ?? []).filter((i) => isSameMonth(parseISO(i.date), month)), [incomes, month])
  if (!accounts || !expenses) return null
  const live = accounts.filter((a) => !a.archived)
  const spent = (id: string) => monthExpenses.filter((e) => e.accountId === id).reduce((s, e) => s + e.amount, 0)
  const received = (id: string) => monthIncomes.filter((i) => i.accountId === id).reduce((s, i) => s + i.amount, 0)
  const credit = live.filter((a) => a.type === 'credit_card')
  const debit = live.filter((a) => a.type === 'debit_card')
  const banks = live.filter((a) => a.type === 'bank_account')
  const unlinked = monthExpenses.filter((e) => !e.accountId).reduce((s, e) => s + e.amount, 0)
  const ending = (a: PaymentAccount) => (a.last4 ? `ending ${a.last4}` : a.bankName || undefined)

  const row = (a: PaymentAccount) => {
    const Icon = ACCOUNT_ICONS[a.type]
    const tone = ACCOUNT_TONE[a.type] ?? ACCOUNT_TONE.credit_card
    const r = received(a.id)
    return (
      <button key={a.id} type="button" onClick={() => setEditing(a)} aria-label={`Edit ${a.label}`} className="fp-row w-full flex items-center gap-3 min-h-[60px] text-left active:opacity-80 transition-opacity">
        <span className="w-[42px] h-[42px] rounded-full flex items-center justify-center shrink-0" style={{ background: tone.tint, color: tone.ink }}>
          <Icon size={19} />
        </span>
        <span className="flex flex-col gap-[1px] flex-1 min-w-0">
          <span className="text-[15px] font-[550] text-white truncate">{a.label}</span>
          {ending(a) && <span className="text-[13px] text-secondary truncate">{ending(a)}</span>}
        </span>
        <span className="flex flex-col gap-[1px] items-end shrink-0">
          <span className="text-[15px] font-semibold text-white tabular-nums">−{formatCurrency(spent(a.id))}</span>
          {r > 0 && <span className="text-[13px] font-medium text-accent-ink tabular-nums">+{formatCurrency(r)}</span>}
        </span>
      </button>
    )
  }
  const group = (title: string, list: PaymentAccount[]) =>
    list.length === 0 ? null : (
      <section className="flex flex-col gap-[2px] fp-wide-card">
        <p className="text-[14px] font-medium text-secondary">{title}</p>
        {list.map(row)}
      </section>
    )

  return (
    <div className="flex flex-col gap-7">
      {credit.length > 0 && (
        <div className="flex flex-col gap-3.5">
          <div
            aria-label="Credit cards, swipe for the next"
            className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory lg:flex-wrap lg:gap-4 lg:overflow-visible -mx-5 px-5 scroll-px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            onScroll={(e) => setCard(Math.round(e.currentTarget.scrollLeft / 328))}
          >
            {credit.map((a, k) => (
              <button key={a.id} type="button" onClick={() => setEditing(a)} className="snap-start shrink-0 w-[min(318px,calc(100vw-72px))] h-[198px] p-5 rounded-[22px] flex flex-col justify-between text-left text-[#fff]" style={{ background: CARD_BG[k % CARD_BG.length] }}>
                <span className="flex justify-between items-start w-full">
                  <span className="flex flex-col gap-[2px] min-w-0">
                    <span className="text-[14px] text-[#E6F2EB] truncate">{a.bankName || 'Credit card'}</span>
                    <span className="text-[18px] font-semibold truncate">{a.label}</span>
                  </span>
                  <CreditCard size={24} className="shrink-0" />
                </span>
                <span className="flex justify-between items-end w-full gap-3">
                  <span className="flex flex-col gap-1">
                    <span className="text-[14px] text-[#E6F2EB]">Spent this month</span>
                    <span className="text-[30px] font-semibold tracking-[-0.04em] tabular-nums">{formatCurrency(spent(a.id))}</span>
                  </span>
                  {a.last4 && <span className="text-[15px] text-[#E6F2EB] whitespace-nowrap">ending {a.last4}</span>}
                </span>
              </button>
            ))}
          </div>
          {credit.length > 1 && (
            <div role="img" aria-label={`Card ${Math.min(card, credit.length - 1) + 1} of ${credit.length}`} className="flex lg:hidden items-center justify-center gap-1.5 h-2">
              {credit.map((a, k) => (
                <span key={a.id} className="h-2 rounded-[4px] transition-all duration-[var(--duration-fast)]" style={{ width: k === Math.min(card, credit.length - 1) ? 20 : 8, background: k === Math.min(card, credit.length - 1) ? GREEN : fill('#C9D3CD') }} />
              ))}
            </div>
          )}
        </div>
      )}

      {live.length === 0 && <p className="text-[15px] text-secondary">No cards or accounts yet.</p>}
      <div className="flex flex-col gap-7 lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
      {group('Credit cards', credit)}
      {group('Debit cards', debit)}
      {group('Bank accounts', banks)}
      <section className="flex flex-col gap-[2px] fp-wide-card">
        <p className="text-[14px] font-medium text-secondary">Not linked</p>
        <div className="flex items-center gap-3 min-h-[60px]">
          <span className="w-[42px] h-[42px] rounded-full bg-[var(--f-f8eadb,#f8eadb)] text-[var(--i-9a5018,#9a5018)] flex items-center justify-center shrink-0">
            <UNASSIGNED_ICON size={19} />
          </span>
          <span className="flex flex-col gap-[1px] flex-1 min-w-0">
            <span className="text-[15px] font-[550] text-white">Cash & UPI</span>
            <span className="text-[13px] text-secondary">No bank picked</span>
          </span>
          <span className="text-[15px] font-semibold text-white tabular-nums">−{formatCurrency(unlinked)}</span>
        </div>
      </section>
      </div>

      <button type="button" onClick={() => setAdding(true)} className="h-[58px] rounded-[22px] border border-dashed border-[var(--f-c9d3cd,#c9d3cd)] flex items-center justify-center gap-2 text-[16px] font-semibold text-white active:opacity-80">
        <Plus size={19} /> Add card or account
      </button>

      <NewPaymentAccountSheet open={adding} onClose={() => setAdding(false)} onSaved={() => setAdding(false)} />
      <NewPaymentAccountSheet
        open={!!editing}
        initial={editing ?? undefined}
        onClose={() => setEditing(null)}
        onSaved={() => setEditing(null)}
        onDelete={async () => {
          if (editing) await paymentAccountRepo.remove(editing.id)
          setEditing(null)
        }}
      />
    </div>
  )
}

