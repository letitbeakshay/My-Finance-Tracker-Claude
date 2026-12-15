import { useMemo, useState } from 'react'
import { addMonths, differenceInCalendarDays, format, isSameMonth, parseISO, setDate, startOfDay, subDays } from 'date-fns'
import { AnimatePresence, motion } from 'framer-motion'
import clsx from 'clsx'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  FileUp,
  Landmark,
  Plus,
  Share2,
  TrendingDown,
  TrendingUp,
  Info,
} from 'lucide-react'
import { Card } from '../ui/card'
import { Money } from '../ui/Money'
import { formatCurrency, formatCurrencyCompact } from '../../lib/currency'
import { loanStats } from '../../lib/loanMath'
import { DURATION, EASE_SMOOTH_OUT } from '../../lib/motion'
import type { TrendPoint } from '../../lib/trend'
import type { TransactionRow } from './TransactionsPanel'
import type { AccountSummary } from './AccountsPanel'
import type { Expense, Loan } from '../../types'
import { StripeBars } from '../ui/StripeBars'

/* ------------------------------------------------------------------------------------------------
 * The Dashboard overview: a calm, airy layout. One headline number with quick actions, small income
 * and spending cards, an activity chart, what is due soon, and the most-used credit card as a card.
 * ---------------------------------------------------------------------------------------------- */

interface Props {
  month: Date
  totalIncome: number
  totalExpenses: number
  incomeTrend: TrendPoint[]
  expenseTrend: TrendPoint[]
  /** Your own spending (reimbursable left out), all months, for the activity chart. */
  expenses: Expense[]
  rows: TransactionRow[]
  loans: Loan[]
  accountSummaries: AccountSummary[]
  onSelectRow: (key: string) => void
  onViewTransactions: () => void
  onViewLoans: () => void
  onOpenBudgets: () => void
  onSelectLoan: (loan: Loan) => void
  onAddExpense: () => void
  onAddIncome: () => void
  onAddLoan: () => void
  onImport: () => void
  onReport: () => void
  /** First fruits and budget cards, rendered in the middle column. */
  giving?: React.ReactNode
}

const pctChange = (points: TrendPoint[]) => {
  const cur = points.at(-1)?.value ?? 0
  const prev = points.at(-2)?.value ?? 0
  return prev > 0 ? ((cur - prev) / prev) * 100 : null
}

const comparable = (pct: number | null): pct is number => pct != null && isFinite(pct) && Math.abs(pct) <= 300

function ChangePill({ pct, goodWhenUp }: { pct: number | null; goodWhenUp: boolean }) {
  if (!comparable(pct)) return null
  const up = pct >= 0
  const good = up === goodWhenUp
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-md px-2 h-6 text-[12px] font-semibold tabular-nums shrink-0',
        good ? 'bg-positive/12 text-positive' : 'bg-danger/12 text-danger',
      )}
    >
      {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
      {Math.abs(pct).toFixed(1)}%
    </span>
  )
}

function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h3 className="text-white text-[17px] font-semibold min-w-0 truncate">{children}</h3>
      {action}
    </div>
  )
}

function ViewAll({ onClick, label = 'See all' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className="shrink-0 flex items-center gap-1 h-8 text-secondary text-[14px] hover:text-white transition-colors duration-[var(--duration-quick)]">
      {label} <ArrowRight size={15} />
    </button>
  )
}

/* ---------------- Headline card with quick actions ---------------- */

function BalanceCard({ totalIncome, totalExpenses, onAddExpense, onAddIncome, onAddLoan, onImport, onReport, onViewTransactions, onOpenBudgets }: Pick<Props, 'totalIncome' | 'totalExpenses' | 'onAddExpense' | 'onAddIncome' | 'onAddLoan' | 'onImport' | 'onReport' | 'onViewTransactions' | 'onOpenBudgets'>) {
  const [hidden, setHidden] = useState(false)
  const left = totalIncome - totalExpenses
  const actions = [
    { label: 'Expense', icon: Plus, onClick: onAddExpense, primary: true },
    { label: 'Income', icon: ArrowDownLeft, onClick: onAddIncome },
    { label: 'Loan', icon: Landmark, onClick: onAddLoan },
    { label: 'Import', icon: FileUp, onClick: onImport },
    { label: 'Report', icon: Share2, onClick: onReport },
  ]
  return (
    <Card className="justify-between gap-7">
      <div>
        <div className="flex items-center justify-between">
          <p className="text-secondary text-[14px]">Spent this month</p>
          <button
            type="button"
            onClick={onViewTransactions}
            aria-label="See this month's transactions"
            className="w-10 h-10 shrink-0 rounded-full bg-primary text-on-primary flex items-center justify-center transition-transform duration-[var(--duration-quick)] ease-smooth-out hover:scale-105 active:scale-95"
          >
            <ArrowUpRight size={16} />
          </button>
        </div>
        <div className="mt-3 flex items-center gap-2 min-w-0">
          <div
            className={clsx('transition-[filter] duration-[var(--duration-fast)] ease-smooth-out', hidden && 'blur-md select-none')}
            aria-hidden={hidden}
          >
            <Money value={totalExpenses} className="fp-amount text-white text-[clamp(30px,9.5vw,44px)] leading-none" />
          </div>
          <button
            type="button"
            onClick={() => setHidden((h) => !h)}
            aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
            className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-tertiary hover:text-white hover:bg-surface transition-colors duration-[var(--duration-quick)]"
          >
            {hidden ? <EyeOff size={17} strokeWidth={1.6} /> : <Eye size={17} strokeWidth={1.6} />}
          </button>
        </div>
        <button
          type="button"
          onClick={onOpenBudgets}
          className="mt-4 inline-flex items-center gap-1.5 max-w-full rounded-full bg-surface pl-3 pr-2 h-8 text-[13px] text-secondary hover:text-white transition-colors duration-[var(--duration-quick)]"
        >
          <Info size={13} strokeWidth={1.8} className="text-tertiary" />
          {totalIncome > 0 ? (
            <>
              {left < 0 ? 'Over income' : 'Left from income'} ·
              <b className={clsx('tabular-nums font-semibold', left < 0 ? 'text-danger' : 'text-white')}>{hidden ? '•••' : formatCurrency(Math.abs(left))}</b>
            </>
          ) : (
            'No income recorded this month'
          )}
          <ChevronRight size={14} className="text-tertiary" />
        </button>
      </div>
      <div>
        <div className="grid grid-cols-5 gap-2 sm:gap-3">
          {actions.map(({ label, icon: Icon, onClick, primary }) => (
            <button key={label} type="button" onClick={onClick} className="group flex flex-col items-center gap-2 min-w-0">
              <span
                className={clsx(
                  'w-full aspect-square max-w-[60px] rounded-[18px] flex items-center justify-center transition-transform duration-[var(--duration-quick)] ease-smooth-out group-active:scale-95',
                  primary ? 'bg-primary text-on-primary' : 'bg-surface text-white',
                )}
              >
                <Icon size={21} />
              </span>
              <span className="text-[12px] text-secondary">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </Card>
  )
}

/* ---------------- Small stat cards ---------------- */

function StatCard({ label, value, pct, goodWhenUp, icon: Icon }: { label: string; value: number; pct: number | null; goodWhenUp: boolean; icon: typeof TrendingUp }) {
  return (
    <Card className="!p-4 sm:!p-5 justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-secondary text-[14px]">{label}</p>
        <span className="w-9 h-9 shrink-0 rounded-full bg-surface text-white flex items-center justify-center">
          <Icon size={16} />
        </span>
      </div>
      <p className="fp-amount text-white text-[clamp(19px,5.6vw,26px)] leading-none">{formatCurrency(value)}</p>
      {comparable(pct) && (
        <div className="flex items-center gap-x-2 gap-y-1 flex-wrap">
          <ChangePill pct={pct} goodWhenUp={goodWhenUp} />
          <p className="text-tertiary text-[12px]">vs last month</p>
        </div>
      )}
    </Card>
  )
}

/* ---------------- Activity chart ---------------- */

function ActivityCard({ expenses, month, expenseTrend }: { expenses: Expense[]; month: Date; expenseTrend: TrendPoint[] }) {
  const [range, setRange] = useState<'week' | 'months'>('week')
  // The week ends today in the current month, or on the last day of a past month.
  const end = isSameMonth(month, new Date()) ? startOfDay(new Date()) : startOfDay(addMonths(setDate(month, 1), 1).getTime() - 1)
  const week = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => subDays(end, 6 - i))
    const sum = (d: Date) => expenses.filter((e) => differenceInCalendarDays(parseISO(e.date), d) === 0).reduce((s, e) => s + e.amount, 0)
    const values = days.map((d) => ({ label: format(d, 'EEE'), value: sum(d) }))
    const prev = Array.from({ length: 7 }, (_, i) => subDays(end, 13 - i)).reduce((s, d) => s + sum(d), 0)
    return { values, total: values.reduce((s, v) => s + v.value, 0), prev }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenses, end.getTime()])
  const bars = range === 'week' ? week.values : expenseTrend.map((p) => ({ label: p.label, value: p.value }))
  const total = range === 'week' ? week.total : expenseTrend.at(-1)?.value ?? 0
  const pct = range === 'week' ? (week.prev > 0 ? ((week.total - week.prev) / week.prev) * 100 : null) : pctChange(expenseTrend)

  return (
    <Card className="justify-between gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-secondary text-[14px]">Spending activity</p>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <p className="fp-amount text-white text-[28px] leading-tight">{formatCurrency(Math.round(total))}</p>
            <ChangePill pct={pct} goodWhenUp={false} />
          </div>
          <p className="text-tertiary text-[13px] mt-0.5">{range === 'week' ? 'Last 7 days, vs the 7 before' : 'Spent this month, vs last month'}</p>
        </div>
        <div className="flex shrink-0 whitespace-nowrap rounded-full bg-surface p-1" role="tablist" aria-label="Activity range">
          {(['week', 'months'] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={range === r}
              onClick={() => setRange(r)}
              className={clsx('h-8 px-3.5 rounded-full text-[13px] font-medium transition-colors', range === r ? 'bg-primary text-on-primary' : 'text-secondary')}
            >
              {r === 'week' ? '7 days' : <><span className="sm:hidden">6M</span><span className="hidden sm:inline">6 months</span></>}
            </button>
          ))}
        </div>
      </div>
      <StripeBars key={range} bars={bars} />
    </Card>
  )
}

/* ---------------- Upcoming payments ---------------- */

interface Due {
  key: string
  title: string
  sub: string
  amount: number
  date: Date
  icon: typeof Landmark
  loan?: Loan
}

function nextCardDue(dueDay: number) {
  const today = startOfDay(new Date())
  let d = setDate(today, Math.min(dueDay, 28))
  if (d < today) d = addMonths(d, 1)
  return d
}

function UpcomingCard({ loans, accountSummaries, onViewLoans, onSelectLoan }: Pick<Props, 'loans' | 'accountSummaries' | 'onViewLoans' | 'onSelectLoan'>) {
  const today = startOfDay(new Date())
  const items: Due[] = []
  for (const loan of loans) {
    if (loan.closed || loan.kind !== 'borrowed' || !loan.nextDueDate) continue
    const date = parseISO(loan.nextDueDate)
    const amount = loan.emi ?? loanStats(loan).emi
    if (differenceInCalendarDays(date, today) > 45) continue
    items.push({ key: `l:${loan.id}`, title: loan.name, sub: 'Loan EMI', amount, date, icon: Landmark, loan })
  }
  for (const s of accountSummaries) {
    if (s.account.type !== 'credit_card' || !s.account.dueDay || s.spent <= 0) continue
    items.push({ key: `c:${s.account.id}`, title: s.account.label, sub: 'Card bill', amount: s.spent, date: nextCardDue(s.account.dueDay), icon: CreditCard })
  }
  items.sort((a, b) => a.date.getTime() - b.date.getTime())
  const when = (d: Date) => {
    const n = differenceInCalendarDays(d, today)
    if (n < 0) return `${-n} day${n === -1 ? '' : 's'} overdue`
    if (n === 0) return 'Due today'
    if (n === 1) return 'Due tomorrow'
    return `Due in ${n} days`
  }
  return (
    <Card>
      <SectionTitle action={loans.length > 0 ? <ViewAll onClick={onViewLoans} /> : undefined}>Upcoming payments</SectionTitle>
      {items.length === 0 ? (
        <p className="text-secondary text-[14px] py-6 text-center">Nothing due in the next few weeks.</p>
      ) : (
        <div className="flex flex-col -mx-2">
          {items.slice(0, 5).map((it) => {
            const n = differenceInCalendarDays(it.date, today)
            const Icon = it.icon
            return (
              <button
                key={it.key}
                type="button"
                onClick={() => (it.loan ? onSelectLoan(it.loan) : undefined)}
                className="flex items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-surface/70 transition-colors duration-[var(--duration-quick)]"
              >
                <span className="w-11 h-11 rounded-full bg-surface flex items-center justify-center text-white shrink-0">
                  <Icon size={17} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-white text-[15px] font-medium truncate">{it.title}</span>
                  <span className="block text-tertiary text-[13px] truncate">{it.sub}</span>
                </span>
                <span className="text-right shrink-0">
                  <span className="block text-white text-[15px] font-medium tabular-nums">{formatCurrency(it.amount)}</span>
                  <span className={clsx('block text-[12px]', n < 0 ? 'text-danger' : n <= 3 ? 'text-warning' : 'text-tertiary')}>{when(it.date)}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </Card>
  )
}

/* ---------------- Credit card ---------------- */

function CreditCardVisual({ accountSummaries }: Pick<Props, 'accountSummaries'>) {
  const cards = accountSummaries.filter((s) => s.account.type === 'credit_card').sort((a, b) => b.spent - a.spent)
  const [i, setI] = useState(0)
  if (cards.length === 0) return null
  const s = cards[i % cards.length]
  const a = s.account
  const used = a.creditLimit ? Math.min(100, (s.spent / a.creditLimit) * 100) : null
  return (
    <Card className="gap-1">
      <SectionTitle
        action={
          cards.length > 1 ? (
            <div className="flex gap-1.5" role="tablist" aria-label="Credit cards">
              {cards.map((c, k) => (
                <button
                  key={c.account.id}
                  type="button"
                  role="tab"
                  aria-selected={k === i % cards.length}
                  aria-label={c.account.label}
                  onClick={() => setI(k)}
                  className={clsx('h-2 rounded-full transition-all duration-[var(--duration-fast)] ease-smooth-out', k === i % cards.length ? 'w-6 bg-primary' : 'w-2 bg-border')}
                />
              ))}
            </div>
          ) : undefined
        }
      >
        Credit card
      </SectionTitle>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={a.id}
          initial={{ opacity: 0, x: 12, filter: 'blur(3px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)', transition: { duration: DURATION.fast, ease: EASE_SMOOTH_OUT } }}
          exit={{ opacity: 0, x: -12, filter: 'blur(3px)', transition: { duration: DURATION.quick, ease: EASE_SMOOTH_OUT } }}
          className="fp-card relative aspect-[1.6/1] rounded-[22px] p-5 overflow-hidden flex flex-col justify-between"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {a.bankName && <p className="text-[13px] opacity-80 truncate">{a.bankName}</p>}
              <p className="text-[17px] font-semibold leading-tight line-clamp-2">{a.label}</p>
            </div>
            <span className="fp-cardchip shrink-0" aria-hidden />
          </div>
          <div>
            <p className="text-[12px] opacity-75">Spent this month</p>
            <p className="fp-amount text-[28px] leading-tight">{formatCurrency(s.spent)}</p>
          </div>
          <div className="flex items-end justify-between gap-3">
            <p className="tracking-[0.2em] text-[14px] opacity-90 tabular-nums">•••• {a.last4 || '····'}</p>
            {a.creditLimit ? <p className="text-[12px] opacity-80 tabular-nums">Limit {formatCurrencyCompact(a.creditLimit)}</p> : null}
          </div>
        </motion.div>
      </AnimatePresence>
      {used != null && (
        <div className="mt-4">
          <div className="h-1.5 rounded-full bg-surface overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-[var(--duration-slow)] ease-smooth-out"
              style={{ width: `${used}%`, ...(used > 80 ? { background: 'var(--color-danger)' } : {}) }}
            />
          </div>
          <p className="text-tertiary text-[12px] mt-1.5 tabular-nums">
            {Math.round(used)}% of limit used{a.dueDay ? ` · bill due on the ${a.dueDay}${ordinal(a.dueDay)}` : ''}
          </p>
        </div>
      )}
    </Card>
  )
}

function ordinal(n: number) {
  const r = n % 100
  if (r >= 11 && r <= 13) return 'th'
  return ['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10] ?? 'th'
}

/* ---------------- Recent transactions ---------------- */

function RecentCard({ rows, onSelectRow, onViewTransactions }: Pick<Props, 'rows' | 'onSelectRow' | 'onViewTransactions'>) {
  return (
    <Card>
      <SectionTitle action={rows.length > 0 ? <ViewAll onClick={onViewTransactions} /> : undefined}>Recent transactions</SectionTitle>
      {rows.length === 0 ? (
        <p className="text-secondary text-[14px] py-6 text-center">Nothing recorded this month yet.</p>
      ) : (
        <div className="flex flex-col -mx-2">
          {rows.slice(0, 6).map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => onSelectRow(r.key)}
              className="flex items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-surface/70 transition-colors duration-[var(--duration-quick)]"
            >
              <span className="w-11 h-11 rounded-full bg-surface flex items-center justify-center text-white shrink-0">{r.icon}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-white text-[15px] font-medium truncate">{r.title}</span>
                <span className="block text-tertiary text-[13px] truncate">
                  {[format(parseISO(r.date), 'd MMM'), r.note].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className={clsx('text-[15px] font-medium tabular-nums shrink-0', r.kind === 'income' ? 'text-positive' : 'text-white')}>
                {r.kind === 'income' ? '+' : '−'}
                {formatCurrency(r.amount)}
              </span>
            </button>
          ))}
        </div>
      )}
    </Card>
  )
}

/* ---------------- Layout ---------------- */

export function DashboardOverview(props: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:gap-5 md:grid-cols-2 xl:grid-cols-12 [&>*]:min-w-0">
      <div className="md:col-span-2 xl:col-span-5 [&>*]:h-full">
        <BalanceCard {...props} />
      </div>
      <div className="grid gap-4 lg:gap-5 grid-cols-2 md:col-span-2 xl:col-span-3 xl:grid-cols-1">
        <StatCard label="Income" value={props.totalIncome} pct={pctChange(props.incomeTrend)} goodWhenUp icon={ArrowDownLeft} />
        <StatCard label="Expenses" value={props.totalExpenses} pct={pctChange(props.expenseTrend)} goodWhenUp={false} icon={ArrowUpRight} />
      </div>
      <div className="md:col-span-2 xl:col-span-4 [&>*]:h-full">
        <UpcomingCard {...props} />
      </div>
      <div className="md:col-span-2 xl:col-span-8 [&>*]:h-full">
        <ActivityCard expenses={props.expenses} month={props.month} expenseTrend={props.expenseTrend} />
      </div>
      <div className="md:col-span-2 xl:col-span-4 [&>*]:h-full">
        <CreditCardVisual accountSummaries={props.accountSummaries} />
      </div>
      <div className="md:col-span-1 xl:col-span-7 [&>*]:h-full">
        <RecentCard {...props} />
      </div>
      <div className="flex flex-col gap-4 lg:gap-5 md:col-span-1 xl:col-span-5 [&>*]:flex-1">{props.giving}</div>
    </div>
  )
}
