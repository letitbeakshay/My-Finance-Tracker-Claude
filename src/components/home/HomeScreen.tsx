import { useMemo, useState } from 'react'
import { format, isSameDay, parseISO, subDays, subMonths } from 'date-fns'
import clsx from 'clsx'
import { ArrowDownLeft, ArrowDownRight, ArrowRight, ArrowUpRight, LayoutGrid, Plus } from 'lucide-react'
import { Card } from '../ui/card'
import { CategoryIcon } from '../ui/CategoryIcon'
import { StripeBars } from '../ui/StripeBars'
import {
  useExpenses,
  useAllCategories,
  useAllPaymentAccounts,
  useEffectiveBudgets,
  useIncomes,
  useSettings,
} from '../../hooks/useLiveData'
import { formatCurrency } from '../../lib/currency'
import {
  filterByMonth,
  todaySpending,
} from '../../lib/analytics'
import { EmptyState } from '../ui/EmptyState'
import { SettingsIcon } from '../ui/icons'
import { HandHeart, Target } from 'lucide-react'
import { FirstFruitsCard } from '../stewardship/FirstFruitsCard'
import { BudgetProgressCard } from '../budget/BudgetProgressCard'
import { monthPlan } from '../../lib/stewardship'
import { ReimbursementCard } from '../stewardship/ReimbursementCard'
import { QuickRepeat } from '../add/QuickRepeat'
import { parentMap } from '../../lib/categoryTree'
import { personalOnly, reimbursableIds } from '../../lib/reimbursement'
import { TransactionSheet } from '../insights/TransactionSheet'
import type { Expense } from '../../types'

interface HomeScreenProps {
  onOpenSettings: () => void
  onOpenStewardship: () => void
  onOpenBudgets: () => void
  onAddExpense: () => void
  onAddIncome?: () => void
  onOpenDashboard?: () => void
  onGive: (amount: number) => void
  name?: string
}

function greeting(now: Date) {
  const h = now.getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function HomeScreen({
  onOpenSettings,
  onOpenStewardship,
  onOpenBudgets,
  onAddExpense,
  onAddIncome,
  onOpenDashboard,
  onGive,
  name,
}: HomeScreenProps) {
  const expenses = useExpenses()
  const categories = useAllCategories()
  const accounts = useAllPaymentAccounts()
  const budgets = useEffectiveBudgets()
  const incomes = useIncomes()
  const settings = useSettings()
  const [selected, setSelected] = useState<Expense | null>(null)
  const today = useMemo(() => new Date(), [])

  const categoryMap = useMemo(() => {
    const map = new Map((categories ?? []).map((c) => [c.id, c]))
    return map
  }, [categories])

  const accountMap = useMemo(() => {
    const map = new Map((accounts ?? []).map((a) => [a.id, a]))
    return map
  }, [accounts])

  const reimbursable = useMemo(() => reimbursableIds(categories ?? []), [categories])
  // Reimbursable spending is paid back, so it is left out of your own totals.
  const personal = useMemo(() => personalOnly(expenses ?? [], reimbursable), [expenses, reimbursable])

  const monthExpenses = useMemo(
    () => filterByMonth(personal, today),
    [personal, today],
  )

  const spent = monthExpenses.reduce((t, e) => t + e.amount, 0)
  const todayTotal = useMemo(() => todaySpending(personal, today), [personal, today])
  // The same point last month, so the change is fair early in the month.
  const lastMonthSoFar = useMemo(() => {
    const last = subMonths(today, 1)
    return filterByMonth(personal, last)
      .filter((e) => parseISO(e.date).getDate() <= today.getDate())
      .reduce((t, e) => t + e.amount, 0)
  }, [personal, today])
  const change = lastMonthSoFar > 0 ? ((spent - lastMonthSoFar) / lastMonthSoFar) * 100 : null
  const [range, setRange] = useState<'week' | 'months'>('week')
  const bars = useMemo(() => {
    if (range === 'week') {
      return Array.from({ length: 7 }, (_, k) => {
        const d = subDays(today, 6 - k)
        return { label: format(d, 'EEE'), value: personal.filter((e) => isSameDay(parseISO(e.date), d)).reduce((t, e) => t + e.amount, 0) }
      })
    }
    return Array.from({ length: 6 }, (_, k) => {
      const m = subMonths(today, 5 - k)
      return { label: format(m, 'MMM'), value: filterByMonth(personal, m).reduce((t, e) => t + e.amount, 0) }
    })
  }, [personal, today, range])
  const barsTotal = bars.reduce((t, b) => t + b.value, 0)
  const recent = useMemo(() => (expenses ?? []).slice(0, 6), [expenses])

  const plan = useMemo(
    () => (expenses && incomes && settings ? monthPlan(personal, incomes, today, settings) : null),
    [expenses, personal, incomes, settings, today],
  )

  if (!expenses) return null

  const [whole, cents] = formatCurrency(spent).split('.')

  return (
    <div className="px-5 pt-4">
      {/* Greeting, like the reference apps: who you are on the left, a few round buttons on the right. */}
      <div className="flex items-center gap-3 mb-7">
        <span className="w-11 h-11 rounded-full bg-primary text-on-primary flex items-center justify-center text-[17px] font-semibold shrink-0">
          {(name?.trim()[0] ?? 'Y').toUpperCase()}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-secondary text-[13px] leading-tight">{greeting(today)}</span>
          <span className="block text-white text-[17px] font-semibold leading-tight mt-0.5 truncate">{name?.split(' ')[0] || 'Welcome'}</span>
        </span>
        {[
          { label: 'Budgets', icon: <Target size={19} />, onClick: onOpenBudgets },
          { label: 'Stewardship', icon: <HandHeart size={19} />, onClick: onOpenStewardship },
          { label: 'Settings', icon: <SettingsIcon size={19} />, onClick: onOpenSettings },
        ].map((b) => (
          <button key={b.label} type="button" onClick={b.onClick} aria-label={b.label} className="w-10 h-10 rounded-full bg-card flex items-center justify-center text-white shrink-0 active:scale-95 transition-transform">
            {b.icon}
          </button>
        ))}
      </div>

      {/* The month's total, large and plain. */}
      <div className="mb-7">
        <div className="flex items-center gap-2">
          <span className="text-secondary text-[14px]">Spent in {format(today, 'MMMM')}</span>
          <span className="px-2 h-5 rounded-md bg-card text-[11px] font-semibold text-secondary flex items-center">{settings?.currency ?? ''}</span>
        </div>
        <div className="flex items-end gap-3 mt-1.5">
          <p className="fp-amount text-white text-[46px] leading-none">
            {whole}
            {cents ? <span className="text-tertiary text-[30px]">.{cents}</span> : null}
          </p>
          {change !== null && (
            <span className={clsx('mb-1.5 px-2 h-6 rounded-md text-[12px] font-semibold flex items-center gap-0.5 tabular-nums', change > 0 ? 'bg-want-soft text-want' : 'bg-[rgba(47,138,91,0.12)] text-positive')}>
              {change > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
              {Math.abs(change).toFixed(1)}%
            </span>
          )}
        </div>
        <p className="text-tertiary text-[13px] mt-1.5">
          Today <span className="text-white font-medium tabular-nums">{formatCurrency(todayTotal)}</span>
          {change !== null && <> · vs the same day last month</>}
        </p>
      </div>

      {/* Square action tiles with a label under each. */}
      <div className="grid grid-cols-4 gap-3 mb-8">
        {[
          { label: 'Expense', icon: <Plus size={22} />, onClick: onAddExpense, solid: true },
          { label: 'Income', icon: <ArrowDownLeft size={22} />, onClick: onAddIncome ?? onAddExpense },
          { label: 'Give', icon: <HandHeart size={22} />, onClick: onOpenStewardship },
          { label: 'Dashboard', icon: <LayoutGrid size={22} />, onClick: onOpenDashboard ?? onOpenBudgets },
        ].map((a) => (
          <button key={a.label} type="button" onClick={a.onClick} className="flex flex-col items-center gap-2 group">
            <span className={clsx('w-full aspect-square max-w-[68px] rounded-[20px] flex items-center justify-center transition-transform group-active:scale-95', a.solid ? 'bg-primary text-on-primary' : 'bg-card text-white')}>
              {a.icon}
            </span>
            <span className="text-[13px] text-secondary">{a.label}</span>
          </button>
        ))}
      </div>

      <QuickRepeat className="mb-8" />

      {/* Total spending with striped bars. */}
      <Card className="mb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-secondary text-[14px]">Total spending</p>
            <p className="fp-amount text-white text-[28px] leading-tight mt-0.5">{formatCurrency(Math.round(barsTotal))}</p>
          </div>
          <div role="tablist" aria-label="Range" className="flex p-1 rounded-full bg-surface">
            {(['week', 'months'] as const).map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={range === r}
                onClick={() => setRange(r)}
                className={clsx('h-8 px-3.5 rounded-full text-[13px] font-medium transition-colors', range === r ? 'bg-primary text-on-primary' : 'text-secondary')}
              >
                {r === 'week' ? '7 days' : '6 months'}
              </button>
            ))}
          </div>
        </div>
        <StripeBars key={range} bars={bars} className="mt-5" />
      </Card>

      {/* Recent transactions, in a plain list. */}
      <Card className="mb-4" padded={false}>
        <div className="flex items-center justify-between px-5 pt-5 pb-1">
          <h2 className="text-white text-[17px] font-semibold">Recent transactions</h2>
          {onOpenDashboard && (
            <button type="button" onClick={onOpenDashboard} className="text-secondary text-[14px] flex items-center gap-1">
              See all <ArrowRight size={15} />
            </button>
          )}
        </div>
        {recent.length === 0 ? (
          <EmptyState title="No expenses yet." actionLabel="Add your first expense" onAction={onAddExpense} />
        ) : (
          <div className="px-5 pb-2">
            {recent.map((e) => {
              const c = categoryMap.get(e.categoryId)
              const acc = e.accountId ? accountMap.get(e.accountId) : undefined
              return (
                <button key={e.id} type="button" onClick={() => setSelected(e)} className="w-full flex items-center gap-3.5 py-3 text-left">
                  <span className="w-11 h-11 rounded-full bg-surface flex items-center justify-center text-white shrink-0">
                    {c ? <CategoryIcon category={c} size={19} /> : null}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-white text-[15px] font-medium truncate">{e.notes || c?.name || 'Expense'}</span>
                    <span className="block text-tertiary text-[13px] truncate">{c?.name ?? 'Other'}{acc ? ` · ${acc.label}` : ''}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block text-white text-[15px] font-medium tabular-nums">−{formatCurrency(e.amount)}</span>
                    <span className="block text-tertiary text-[12px]">{format(parseISO(e.date), 'd MMM')}</span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </Card>

      <div className="flex flex-col gap-4 mb-8">
        {plan && settings && <FirstFruitsCard plan={plan} givingPercent={settings.givingPercent} onGive={onGive} compact />}
        {budgets && categories && (
          <BudgetProgressCard
            budgets={budgets}
            expenses={expenses}
            categories={categories}
            parents={parentMap(categories)}
            reimbursable={reimbursable}
            month={today}
            onOpenBudgets={onOpenBudgets}
          />
        )}
        {categories && (
          <div className="empty:hidden">
            <ReimbursementCard expenses={expenses} categories={categories} limit={3} />
          </div>
        )}
      </div>

      <TransactionSheet
        expense={selected}
        category={selected ? categoryMap.get(selected.categoryId) : undefined}
        account={selected?.accountId ? accountMap.get(selected.accountId) : undefined}
        onClose={() => setSelected(null)}
      />
    </div>
  )
}
