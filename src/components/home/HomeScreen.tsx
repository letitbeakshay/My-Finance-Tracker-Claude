import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { format, parseISO } from 'date-fns'
import clsx from 'clsx'
import {
  ArrowDownLeft,
  Bell,
  CalendarDays,
  ChevronRight,
  CreditCard,
  FileText,
  HandHeart,
  MessageSquareHeart,
  PiggyBank,
  Plus,
  ReceiptText,
  Target,
  Users,
} from 'lucide-react'
import { CategoryIcon } from '../ui/CategoryIcon'
import { LoanDues } from './LoanDues'
import { RowCard, SettingsRow } from '../settings/AccountCard'
import { FEEDBACK_ROW } from '../../lib/feedback'
import { NoticesSheet } from './NoticesSheet'
import { useNotices } from '../../lib/notices'
import { EmptyState } from '../ui/EmptyState'
import { formatCurrency } from '../../lib/currency'
import { ACTION_COLOR, GLANCE_COLOR, KIND_COLOR, greeting } from '../../lib/kinds'
import { useHomeSummary, type Change, type RecentRow } from '../../hooks/useHomeSummary'
import { INCOME_ICON } from '../../lib/dataIcons'
import { TransactionSheet } from '../insights/TransactionSheet'
import { IncomeSheet } from '../data/ManageSheets'
import { MonthReport } from '../report/MonthReport'
import { useAllCategories, useAllPaymentAccounts, useSplitEvents, useSplits } from '../../hooks/useLiveData'
import { friendBalances, type Split } from '../../lib/splits'
import { ProfilePhoto } from '../ui/ProfilePhoto'
import { openSplits } from '../../lib/splitNav'
import type { Section } from '../data/SectionNav'
import type { Expense, Income } from '../../types'
import { fill } from '../../lib/tones'

interface HomeScreenProps {
  name?: string
  onOpenBudgets: () => void
  onOpenStewardship: () => void
  /** Opens one part of the money pages (transactions, income, loans, accounts…). */
  onOpenSection: (section: Section) => void
  onOpenSettings: () => void
  onFeedback: () => void
  /** Opens a partner's waiting invite. */
  onAnswerInvite: (token: string) => void
  onOpenPartner: () => void
  onAddExpense: () => void
  onAddIncome: () => void
}

const money = (n: number) => formatCurrency(n)

/** V2 Home: who you are, what you spent against your budget, quick actions, recent money and a glance at the rest. */
export function HomeScreen({ name, onOpenBudgets, onOpenStewardship, onOpenSection, onOpenSettings, onFeedback, onAnswerInvite, onOpenPartner, onAddExpense, onAddIncome }: HomeScreenProps) {
  const home = useHomeSummary()
  const [expense, setExpense] = useState<Expense | null>(null)
  const [income, setIncome] = useState<Income | null>(null)
  const [reporting, setReporting] = useState(false)
  const [bell, setBell] = useState(false)
  const { notices, unread, reload, markSeen } = useNotices()
  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [reload])
  function closeBell() {
    setBell(false)
    markSeen()
  }
  const now = useMemo(() => new Date(), [])

  if (!home) return null
  const first = name?.trim().split(/\s+/)[0]
  const b = home.budget

  return (
    <div className="px-5 pt-3 w-full max-w-[560px] lg:max-w-[1080px] 2xl:max-w-[1240px] mx-auto">
      <header className="flex items-center gap-3 h-12 mb-7">
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Your profile"
          className="w-11 h-11 rounded-full shrink-0"
        >
          <ProfilePhoto name={name} size={44} textSize={17} />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-secondary text-[13px] leading-snug">{greeting(now)}</p>
          <h1 className="text-white text-[17px] font-semibold leading-snug truncate">{first || 'Welcome'}</h1>
        </div>
        <button
          type="button"
          onClick={() => setBell(true)}
          aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
          className="relative w-11 h-11 rounded-full bg-card flex items-center justify-center text-white shrink-0"
        >
          <Bell size={20} strokeWidth={1.75} />
          {unread > 0 && <span aria-hidden className="absolute top-2 right-2.5 w-2.5 h-2.5 rounded-full bg-danger border-2 border-card animate-pop-in" />}
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-7 lg:gap-8 items-start [&>*]:min-w-0">
        <div className="flex flex-col gap-7 min-w-0">
          {/* The month's spending against the budget. The whole card opens Budgets. */}
          <button type="button" onClick={onOpenBudgets} style={{ color: '#fff' }} className="hero text-left rounded-[28px] px-[22px] py-6 flex flex-col gap-4 transition-transform duration-[var(--duration-quick)] active:scale-[0.99]">
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-[15px] leading-snug !text-[#c4dcd0]">Spent in {format(home.month, 'MMMM')}</span>
              <span className="fp-amount text-[clamp(40px,14vw,56px)] leading-[1.05] tracking-[-0.045em] truncate">{money(home.spent)}</span>
            </div>
            <div role="img" aria-label={b ? `${b.pct} percent of your budget used` : 'No budget set'} className="h-1.5 rounded-full bg-[rgba(255,255,255,0.22)] overflow-hidden flex">
              <span className="rounded-full bg-[#fff]" style={{ width: `${Math.min(100, b?.pct ?? 0)}%` }} />
            </div>
            <div className="flex items-center justify-between gap-3 text-[15px] leading-snug min-w-0">
              {b ? (
                <>
                  <span className="font-semibold truncate">{b.remaining >= 0 ? `${money(b.remaining)} left` : `${money(-b.remaining)} over`}</span>
                  <span className="!text-[#c4dcd0] truncate">of {money(b.limit)} budget</span>
                </>
              ) : (
                <span className="!text-[#c4dcd0]">Set a budget to see what is left</span>
              )}
            </div>
          </button>

          <div className="grid grid-cols-4 gap-2">
            <ActionTile label="Expense" tone="expense" icon={<Plus size={22} strokeWidth={1.75} />} onClick={onAddExpense} />
            <ActionTile label="Income" tone="income" icon={<ArrowDownLeft size={22} strokeWidth={1.75} />} onClick={onAddIncome} />
            <ActionTile label="Give" tone="give" icon={<HandHeart size={22} strokeWidth={1.75} />} onClick={onOpenStewardship} />
            <ActionTile label="Report" tone="plain" icon={<FileText size={20} strokeWidth={1.75} />} onClick={() => setReporting(true)} />
          </div>

          <LoanDues dues={home.loanDues} onOpenLoans={() => onOpenSection('loans')} />

          <section className="flex flex-col gap-0.5 fp-wide-card">
            <div className="flex items-center justify-between gap-3 min-h-11">
              <h2 className="text-white text-[19px] font-semibold tracking-[-0.015em]">Recent transactions</h2>
              <button type="button" onClick={() => onOpenSection('transactions')} className="h-11 flex items-center gap-0.5 text-secondary text-[14px] font-medium">
                See all <ChevronRight size={16} strokeWidth={1.75} />
              </button>
            </div>
            {home.recent.length === 0 ? (
              <EmptyState title="No expenses yet." actionLabel="Add your first expense" onAction={onAddExpense} />
            ) : (
              home.recent.map((r) => (
                <RecentItem key={r.key} row={r} onOpen={() => (r.expense ? setExpense(r.expense) : r.income ? setIncome(r.income) : undefined)} />
              ))
            )}
          </section>
        </div>

        <div className="flex flex-col gap-7 min-w-0">
          <div className="grid grid-cols-2 gap-2.5 [&>*]:min-w-0">
            <SumTile label="Income" value={home.income} tint={ACTION_COLOR.income.soft} change={home.incomeChange} goodWhenUp onClick={() => onOpenSection('income')} />
            <SumTile label="Expenses" value={home.spent} tint={ACTION_COLOR.expense.soft} change={home.expenseChange} goodWhenUp={false} onClick={() => onOpenSection('expenses')} />
          </div>

          <section className="flex flex-col gap-3">
            <h2 className="text-white text-[19px] font-semibold tracking-[-0.015em]">At a glance</h2>
            <div className="grid grid-cols-2 gap-2.5 [&>*]:min-w-0">
              <Glance
                tone="upcoming"
                icon={<CalendarDays size={19} strokeWidth={1.75} />}
                label="Upcoming payments"
                value={money(home.upcoming.total)}
                status={home.upcoming.count === 0 ? 'Nothing due in 2 weeks' : `${home.upcoming.count} due in 2 weeks`}
                onClick={() => onOpenSection('loans')}
              />
              <Glance
                tone="budgets"
                icon={<Target size={19} strokeWidth={1.75} />}
                label="Budgets"
                value={home.budgets.pct === null ? 'Not set' : `${home.budgets.pct}% used`}
                status={home.budgets.count === 0 ? 'Plan your month' : home.budgets.over === 0 ? 'All within limits' : `${home.budgets.over} over ${home.budgets.over === 1 ? 'its' : 'their'} limit`}
                onClick={onOpenBudgets}
              />
              <Glance
                tone="cards"
                icon={<CreditCard size={19} strokeWidth={1.75} />}
                label="Credit cards"
                value={money(home.cards.spent)}
                status={home.cards.count === 0 ? 'Nothing on cards yet' : `Spent on ${home.cards.count} card${home.cards.count === 1 ? '' : 's'}`}
                onClick={() => onOpenSection('accounts')}
              />
              <Glance
                tone="giving"
                icon={<HandHeart size={19} strokeWidth={1.75} />}
                label="First fruits"
                value={money(home.giving.given)}
                status={home.giving.target <= 0 ? 'Add income to see your portion' : home.giving.remaining > 0 ? `${money(home.giving.remaining)} still to give` : 'Given in full'}
                onClick={onOpenStewardship}
              />
              <Glance
                tone="reimbursements"
                icon={<ReceiptText size={19} strokeWidth={1.75} />}
                label="Reimbursements"
                value={money(home.reimbursements.total)}
                status={home.reimbursements.count === 0 ? 'Nothing waiting' : `${home.reimbursements.count} waiting`}
                onClick={() => onOpenSection('reimbursements')}
              />
              <Glance
                tone="savings"
                icon={<PiggyBank size={19} strokeWidth={1.75} />}
                label="Savings"
                value={money(home.savings.saved)}
                status={home.savings.count === 0 ? 'Start a savings plan' : `In ${home.savings.count} plan${home.savings.count === 1 ? '' : 's'}`}
                onClick={() => onOpenSection('savings')}
              />
              <SplitsGlance />
            </div>
          </section>

          {/* On computers it is in the sidebar. */}
          <div className="md:hidden">
            <RowCard><SettingsRow icon={MessageSquareHeart} label={FEEDBACK_ROW} onClick={onFeedback} /></RowCard>
          </div>
        </div>
      </div>

      <Sheets expense={expense} income={income} onCloseExpense={() => setExpense(null)} onCloseIncome={() => setIncome(null)} />
      {reporting && <MonthReport name={name} onClose={() => setReporting(false)} />}
      <NoticesSheet
        open={bell}
        notices={notices}
        onClose={closeBell}
        onAnswer={(token) => {
          closeBell()
          onAnswerInvite(token)
        }}
        onPartner={() => {
          closeBell()
          onOpenPartner()
        }}
      />
    </div>
  )
}

function ActionTile({ label, tone, icon, onClick }: { label: string; tone: keyof typeof ACTION_COLOR; icon: ReactNode; onClick: () => void }) {
  const c = ACTION_COLOR[tone]
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-[82px] rounded-[22px] flex flex-col items-center justify-center gap-2 text-white text-[13px] font-semibold transition-transform duration-[var(--duration-quick)] active:scale-95"
      style={{ background: tone === 'plain' ? fill('#fff') : c.tint, boxShadow: `inset 0 0 0 1px ${c.ring}` }}
    >
      <span className="w-[34px] h-[34px] rounded-full flex items-center justify-center" style={{ background: tone === 'plain' ? c.soft : c.ink, color: tone === 'plain' ? c.ink : 'var(--color-on-type)' }}>
        {icon}
      </span>
      {label}
    </button>
  )
}

function RecentItem({ row, onOpen }: { row: RecentRow; onOpen: () => void }) {
  const c = KIND_COLOR[row.colour]
  return (
    <button type="button" onClick={onOpen} className="fp-row w-full flex items-center gap-3 min-h-[60px] text-left">
      <span className="w-[42px] h-[42px] rounded-full flex items-center justify-center shrink-0" style={{ background: c.tint, color: c.ink }}>
        {row.category ? <CategoryIcon category={row.category} size={19} /> : <INCOME_ICON size={19} />}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-white text-[15px] font-[550] leading-snug truncate">{row.title}</span>
        <span className="block text-secondary text-[13px] leading-snug truncate">{row.subtitle}</span>
      </span>
      <span className="text-right shrink-0">
        <span className={clsx('block text-[15px] font-semibold leading-snug tabular-nums', row.kind === 'income' ? 'text-positive' : 'text-white')}>
          {row.kind === 'income' ? '+' : '−'}
          {money(row.amount)}
        </span>
        <span className="block text-secondary text-[13px] leading-snug">{format(parseISO(row.date), 'd MMM')}</span>
      </span>
    </button>
  )
}

function SumTile({ label, value, tint, change, goodWhenUp, onClick }: { label: string; value: number; tint: string; change: Change | null; goodWhenUp: boolean; onClick: () => void }) {
  const good = change ? change.up === goodWhenUp : true
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left rounded-[22px] p-4 flex flex-col gap-1 transition-transform duration-[var(--duration-quick)] active:scale-[0.98]"
      style={{ background: tint, boxShadow: '0 1px 3px rgba(31,45,39,0.05)' }}
    >
      <span className="text-secondary text-[14px]">{label}</span>
      <span className="fp-amount text-white text-[23px] leading-tight tracking-[-0.015em] truncate">{money(value)}</span>
      <span className={clsx('text-[13px] font-medium line-clamp-2', change ? (good ? 'text-positive' : 'text-danger') : 'text-secondary')}>
        {change ? `${change.pct.toFixed(1)}% ${change.up ? 'more' : 'less'} than ${change.prevLabel}` : 'This month so far'}
      </span>
    </button>
  )
}

/** Splits with friends: what friends owe you, across every split. */
function SplitsGlance() {
  const splits = useSplits()
  const events = useSplitEvents()
  const list = (splits ?? []).filter((x): x is Split => !!x)
  const friends = friendBalances(list, events ?? new Map())
  const owed = friends.reduce((a, f) => a + Math.max(0, f.balance), 0)
  const owe = friends.reduce((a, f) => a + Math.max(0, -f.balance), 0)
  const claims = friends.reduce((a, f) => a + f.claims, 0)
  return (
    <Glance
      wide
      tone="splits"
      icon={<Users size={19} strokeWidth={1.75} />}
      label="Splits with friends"
      value={list.length === 0 ? 'Split a bill' : `${money(owed)} to come back`}
      status={list.length === 0 ? 'Share a bill, friends see their share' : claims > 0 ? `${claims} ${claims === 1 ? 'friend says they' : 'friends say they'} paid` : owe > 0 ? `You owe ${money(owe)}` : owed > 0 ? 'Waiting on friends' : 'All settled'}
      onClick={() => openSplits()}
    />
  )
}

function Glance({ tone, icon, label, value, status, onClick, wide }: { tone: keyof typeof GLANCE_COLOR; icon: ReactNode; label: string; value: string; status: string; onClick: () => void; wide?: boolean }) {
  const c = GLANCE_COLOR[tone]
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(wide && 'col-span-2', 'text-left rounded-[22px] p-4 flex flex-col gap-2.5 transition-transform duration-[var(--duration-quick)] active:scale-[0.98]')}
      style={{ background: c.tint, boxShadow: '0 1px 3px rgba(31,45,39,0.05)' }}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="w-9 h-9 rounded-full flex items-center justify-center text-on-type" style={{ background: c.ink }}>
          {icon}
        </span>
        <ChevronRight size={18} strokeWidth={1.75} className="text-secondary" />
      </span>
      <span className="flex flex-col gap-0.5 min-w-0">
        <span className="text-secondary text-[14px] leading-snug line-clamp-2 [overflow-wrap:anywhere]">{label}</span>
        <span className="fp-amount text-white text-[22px] leading-tight tracking-[-0.02em] truncate">{value}</span>
        <span className="text-[13px] font-medium leading-snug line-clamp-2" style={{ color: c.ink }}>
          {status}
        </span>
      </span>
    </button>
  )
}

/** The detail sheets for a tapped row. They load their own lists only when open. */
function Sheets({ expense, income, onCloseExpense, onCloseIncome }: { expense: Expense | null; income: Income | null; onCloseExpense: () => void; onCloseIncome: () => void }) {
  const categories = useAllCategories()
  const accounts = useAllPaymentAccounts()
  const cat = expense ? categories?.find((c) => c.id === expense.categoryId) : undefined
  const acc = expense?.accountId ? accounts?.find((a) => a.id === expense.accountId) : undefined
  return (
    <>
      <TransactionSheet expense={expense} category={cat} account={acc} onClose={onCloseExpense} />
      <IncomeSheet income={income} onClose={onCloseIncome} />
    </>
  )
}

