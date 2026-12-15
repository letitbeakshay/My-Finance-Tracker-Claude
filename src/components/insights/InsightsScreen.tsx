import { useMemo, useState } from 'react'
import { addMonths, format, isSameMonth, parseISO, subMonths } from 'date-fns'
import clsx from 'clsx'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, PiggyBank, Search, Sprout, TriangleAlert } from 'lucide-react'
import { useAllCategories, useAllPaymentAccounts, useBudgetItems, useEffectiveBudgets, useExpenses, useIncomes } from '../../hooks/useLiveData'
import { budgetProgress } from '../../lib/budgets'
import { itemsForMonth } from '../../lib/planMonth'
import { parentMap, topLevelId } from '../../lib/categoryTree'
import { earnedOnly } from '../../lib/reimbursement'
import { formatCurrency, formatCurrencyCompact } from '../../lib/currency'
import { CATEGORICAL_DARK, CHART_OTHER_COLOR } from '../../lib/chartPalette'
import { Card } from '../ui/card'
import { CategoryIcon } from '../ui/CategoryIcon'
import { GodPleasingCard } from '../stewardship/GodPleasingCard'
import { personalOnly, reimbursableIds } from '../../lib/reimbursement'
import {
  categoryBreakdown,
  filterByMonth,
  paymentMethodBreakdown,
  sum,
  typeBreakdown,
} from '../../lib/analytics'
import { SpendExplorer } from './SpendExplorer'
import { PaymentMethodChart } from './PaymentMethodChart'
import { RegretList } from './RegretList'
import { MonthlySummary } from './MonthlySummary'
import { SearchBar } from './SearchBar'
import { FilterSheet, type Filters } from './FilterSheet'
import { TransactionItem } from '../home/TransactionItem'
import { TransactionSheet } from './TransactionSheet'
import { EmptyState } from '../ui/EmptyState'
import { SettingsIcon } from '../ui/icons'
import type { Expense } from '../../types'

interface InsightsScreenProps {
  onOpenSettings: () => void
}

type Tab = 'overview' | 'categories' | 'explore'

export function InsightsScreen({ onOpenSettings }: InsightsScreenProps) {
  const expenses = useExpenses()
  const incomes = useIncomes()
  const categories = useAllCategories()
  const accounts = useAllPaymentAccounts()
  const [month, setMonth] = useState(new Date())
  const budgets = useEffectiveBudgets(month)
  const planItems = itemsForMonth(useBudgetItems(), month)
  const [tab, setTab] = useState<Tab>('overview')
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<Filters>({ categoryId: null, type: null, paymentMethod: null })
  const [filterOpen, setFilterOpen] = useState(false)
  const [selected, setSelected] = useState<Expense | null>(null)

  const categoryMap = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  const accountMap = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a])), [accounts])
  const reimbursable = useMemo(() => reimbursableIds(categories ?? []), [categories])
  const parents = useMemo(() => parentMap(categories ?? []), [categories])
  // Reimbursable spending is paid back, so these charts show your own spending only.
  const personal = useMemo(() => personalOnly(expenses ?? [], reimbursable), [expenses, reimbursable])
  const earned = useMemo(() => earnedOnly(incomes ?? []), [incomes])
  const monthExpenses = useMemo(() => filterByMonth(personal, month), [personal, month])
  const spent = sum(monthExpenses)
  const breakdown = useMemo(() => typeBreakdown(monthExpenses), [monthExpenses])
  const payBreakdown = useMemo(() => paymentMethodBreakdown(monthExpenses), [monthExpenses])
  const topCats = useMemo(
    () => categoryBreakdown(monthExpenses.map((e) => ({ ...e, categoryId: topLevelId(e.categoryId, parents) }))),
    [monthExpenses, parents],
  )

  // Six months of income against spending, ending with the chosen month.
  const months = useMemo(
    () =>
      Array.from({ length: 6 }, (_, k) => {
        const m = subMonths(month, 5 - k)
        const inc = earned.filter((i) => isSameMonth(parseISO(i.date), m)).reduce((t, i) => t + i.amount, 0)
        return { label: format(m, 'MMM'), income: inc, spent: sum(filterByMonth(personal, m)) }
      }),
    [earned, personal, month],
  )
  const income = months[5].income
  const kept = income - spent
  const keptPct = income > 0 ? Math.round((kept / income) * 100) : null

  const planTotal = planItems.reduce((t, i) => t + i.amount, 0)
  const overall = useMemo(
    () => (budgets && expenses ? budgetProgress(budgets, expenses, month, { parents, reimbursable, overallLimit: planTotal }).overall : null),
    [budgets, expenses, month, parents, reimbursable, planTotal],
  )

  const activeFilterCount = Object.values(filters).filter(Boolean).length
  const filteredResults = useMemo(() => {
    let list = monthExpenses
    if (filters.categoryId) list = list.filter((e) => e.categoryId === filters.categoryId)
    if (filters.type) list = list.filter((e) => e.type === filters.type)
    if (filters.paymentMethod) list = list.filter((e) => e.paymentMethod === filters.paymentMethod)
    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter((e) => {
        const category = categoryMap.get(e.categoryId)
        const dateLabel = parseISO(e.date).toLocaleDateString('en-IN')
        return category?.name.toLowerCase().includes(q) || e.notes?.toLowerCase().includes(q) || String(e.amount).includes(q) || dateLabel.includes(q)
      })
    }
    return list
  }, [monthExpenses, filters, search, categoryMap])
  const isFilteringOrSearching = search.trim().length > 0 || activeFilterCount > 0
  const atNow = isSameMonth(month, new Date())

  if (!expenses) return null

  return (
    <div className="px-5 pt-4">
      {/* Header: search, the title, settings. */}
      <div className="flex items-center justify-between mb-4">
        <button type="button" onClick={() => setSearchOpen((v) => !v)} aria-label="Search" aria-expanded={searchOpen} className={clsx('w-10 h-10 rounded-full flex items-center justify-center', searchOpen ? 'bg-primary text-on-primary' : 'bg-card text-white')}>
          <Search size={18} />
        </button>
        <h1 className="text-white text-[20px] font-semibold">Analytics</h1>
        <button type="button" onClick={onOpenSettings} aria-label="Settings" className="w-10 h-10 rounded-full bg-card flex items-center justify-center text-white">
          <SettingsIcon size={18} />
        </button>
      </div>

      {/* Month, as a small switcher. */}
      <div className="flex items-center justify-center gap-1 mb-4">
        <button type="button" onClick={() => setMonth(subMonths(month, 1))} aria-label="Previous month" className="w-9 h-9 flex items-center justify-center text-tertiary"><ChevronLeft size={18} /></button>
        <span className="min-w-[150px] text-center text-white text-[15px] font-medium">{format(month, 'MMMM yyyy')}</span>
        <button type="button" onClick={() => setMonth(addMonths(month, 1))} disabled={atNow} aria-label="Next month" className="w-9 h-9 flex items-center justify-center text-tertiary disabled:opacity-30"><ChevronRight size={18} /></button>
      </div>

      {searchOpen && (
        <SearchBar value={search} onChange={setSearch} onOpenFilters={() => setFilterOpen(true)} activeFilterCount={activeFilterCount} />
      )}

      {isFilteringOrSearching ? (
        <div className="mb-8">
          <h3 className="text-white text-[17px] font-semibold mb-1">
            {filteredResults.length} result{filteredResults.length === 1 ? '' : 's'}
          </h3>
          {filteredResults.length === 0 ? (
            <EmptyState title="No matching transactions." />
          ) : (
            <div className="divide-y divide-border/60">
              {filteredResults.map((e) => (
                <TransactionItem key={e.id} expense={e} category={categoryMap.get(e.categoryId)} account={e.accountId ? accountMap.get(e.accountId) : undefined} onClick={() => setSelected(e)} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Tabs: a black pill on a grey track. */}
          <div role="tablist" aria-label="Analytics" className="grid grid-cols-3 p-1 rounded-full bg-card mb-5">
            {([
              ['overview', 'Overview'],
              ['categories', 'Categories'],
              ['explore', 'Explore'],
            ] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={clsx('h-10 rounded-full text-[14px] font-medium transition-colors', tab === k ? 'bg-primary text-on-primary' : 'text-secondary')}>
                {label}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <>
              <Card className="mb-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-white text-[17px] font-semibold">Income vs expenses</h2>
                  <span className="text-tertiary text-[13px]">6 months</span>
                </div>
                <PairBars months={months} />
                <div className="flex items-center gap-4 text-[12px] text-secondary">
                  <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-[4px] fp-hatch" /> Income</span>
                  <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-[4px] bg-primary" /> Spent</span>
                </div>
              </Card>

              <div className="grid grid-cols-2 gap-3 mb-3">
                <MiniStat label="Income" icon={<ArrowDownLeft size={15} />} value={formatCurrency(income)} values={months.map((m) => m.income)} />
                <MiniStat label="Expenses" icon={<ArrowUpRight size={15} />} value={formatCurrency(spent)} values={months.map((m) => m.spent)} />
              </div>
              <Card className="mb-3 !py-4 flex-row items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-surface flex items-center justify-center text-white shrink-0"><PiggyBank size={18} /></span>
                <span className="flex-1 text-secondary text-[14px]">Kept from income</span>
                <span className={clsx('fp-amount text-[22px]', kept < 0 ? 'text-danger' : 'text-positive')}>{keptPct === null ? '—' : `${keptPct}%`}</span>
              </Card>

              <Card className="mb-3">
                <h2 className="text-white text-[17px] font-semibold mb-2">Where it went</h2>
                {([
                  ['Needs', breakdown.needs, breakdown.needsPct, 'var(--color-need)'],
                  ['Wants', breakdown.wants, breakdown.wantsPct, 'var(--color-want)'],
                  ['Savings', breakdown.savings, breakdown.savingsPct, 'var(--color-savings)'],
                  ['Giving', breakdown.giving, breakdown.givingPct, 'var(--color-giving)'],
                ] as const).map(([label, amount, pct, color]) => (
                  <div key={label} className="flex items-center gap-3 py-2.5 border-b border-border last:border-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
                    <span className="flex-1 text-secondary text-[15px]">{label}</span>
                    <span className="text-tertiary text-[13px] tabular-nums w-10 text-right">{Math.round(pct)}%</span>
                    <span className="text-white text-[15px] font-medium tabular-nums w-28 text-right">{formatCurrency(amount)}</span>
                  </div>
                ))}
              </Card>

              <Card className="mb-8">
                <h2 className="text-white text-[17px] font-semibold mb-1">Top categories</h2>
                {topCats.length === 0 && <p className="text-tertiary text-[14px] py-4">Nothing spent this month yet.</p>}
                {topCats.slice(0, 5).map((t) => {
                  const c = categoryMap.get(t.categoryId)
                  return (
                    <div key={t.categoryId} className="flex items-center gap-3 py-2.5">
                      <span className="w-10 h-10 rounded-[12px] bg-primary text-on-primary flex items-center justify-center shrink-0">{c ? <CategoryIcon category={c} size={17} /> : null}</span>
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-white text-[15px] truncate">{c?.name ?? 'Other'}</span>
                          <span className="text-white text-[15px] font-medium tabular-nums">{formatCurrency(t.amount)}</span>
                        </span>
                        <span className="block h-2 mt-1.5 rounded-full fp-hatch overflow-hidden">
                          <span className="block h-full bg-primary rounded-full" style={{ width: `${spent ? (t.amount / spent) * 100 : 0}%` }} />
                        </span>
                      </span>
                    </div>
                  )
                })}
              </Card>
            </>
          )}

          {tab === 'categories' && (
            <>
              {monthExpenses.length === 0 ? (
                <EmptyState title="No expenses this month yet." />
              ) : (
                <>
                  <Card className="mb-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-white text-[17px] font-semibold">Your spending</h2>
                      <span className="text-tertiary text-[13px]">{format(month, 'MMM yyyy')}</span>
                    </div>
                    <Donut parts={topCats} total={spent} />
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                      {topCats.slice(0, 6).map((t, i) => (
                        <span key={t.categoryId} className="flex items-center gap-2 text-[13px] min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: i < 5 ? CATEGORICAL_DARK[i] : CHART_OTHER_COLOR }} />
                          <span className="text-secondary truncate flex-1">{i < 5 ? categoryMap.get(t.categoryId)?.name ?? 'Other' : 'Others'}</span>
                          <span className="text-white font-medium tabular-nums">{Math.round(((i < 5 ? t.amount : topCats.slice(5).reduce((x, y) => x + y.amount, 0)) / spent) * 100)}%</span>
                        </span>
                      ))}
                    </div>
                  </Card>

                  {overall && (
                    <Card className="mb-3 !py-4 flex-row items-center gap-3">
                      <span className={clsx('w-10 h-10 rounded-full flex items-center justify-center shrink-0', overall.status === 'over' ? 'bg-want-soft text-want' : 'bg-[rgba(47,138,91,0.12)] text-positive')}>
                        {overall.status === 'over' ? <TriangleAlert size={18} /> : <Sprout size={18} />}
                      </span>
                      <span className="flex-1">
                        <span className="block text-white text-[15px] font-semibold">
                          {overall.status === 'over'
                            ? `You are ${Math.abs(100 - overall.pct)}% over your plan`
                            : `You are ${Math.max(0, 100 - overall.pct)}% under your plan`}
                        </span>
                        <span className="block text-secondary text-[13px]">{formatCurrency(overall.spent)} of {formatCurrency(overall.limit)} this month</span>
                      </span>
                    </Card>
                  )}

                  <PaymentMethodChart breakdown={payBreakdown} />
                  <RegretList expenses={monthExpenses} categoryMap={categoryMap} onSelect={setSelected} />
                  {categories && <GodPleasingCard expenses={monthExpenses} categories={categories} />}
                  <div className="h-8" />
                  <MonthlySummary needsPct={breakdown.needsPct} wantsPct={breakdown.wantsPct} savingsPct={breakdown.savingsPct} givingPct={breakdown.givingPct} />
                </>
              )}
            </>
          )}

          {tab === 'explore' && (
            <SpendExplorer expenses={personal} month={month} categories={categories ?? []} accounts={accounts ?? []} onSelect={setSelected} />
          )}
        </>
      )}

      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} categories={categories ?? []} filters={filters} onChange={setFilters} />
      <TransactionSheet
        expense={selected}
        category={selected ? categoryMap.get(selected.categoryId) : undefined}
        account={selected?.accountId ? accountMap.get(selected.accountId) : undefined}
        onClose={() => setSelected(null)}
      />
    </div>
  )
}

/** Income (hatched) and spending (solid) side by side for each month; tap a month to see both amounts. */
function PairBars({ months }: { months: { label: string; income: number; spent: number }[] }) {
  const [picked, setPicked] = useState(months.length - 1)
  const max = Math.max(...months.flatMap((m) => [m.income, m.spent]), 1)
  const H = 140
  const p = months[picked]
  return (
    <div className="mt-4 mb-3">
      <div className="h-6 text-[13px] text-secondary tabular-nums">
        {p.label}: <span className="text-white font-medium">{formatCurrency(p.income)}</span> in · <span className="text-white font-medium">{formatCurrency(p.spent)}</span> out
      </div>
      <div className="flex items-end gap-2" style={{ height: H + 26 }}>
        {months.map((m, i) => (
          <button key={m.label + i} type="button" onClick={() => setPicked(i)} aria-pressed={picked === i} aria-label={`${m.label}: income ${formatCurrency(m.income)}, spent ${formatCurrency(m.spent)}`} className="flex-1 flex flex-col items-center justify-end h-full">
            <span className="flex items-end gap-1 w-full justify-center">
              <span className={clsx('w-[40%] max-w-[16px] rounded-[6px] fp-hatch transition-opacity', picked !== i && 'opacity-60')} style={{ height: Math.max(4, (m.income / max) * H) }} />
              <span className={clsx('w-[40%] max-w-[16px] rounded-[6px] bg-primary transition-opacity', picked !== i && 'opacity-35')} style={{ height: Math.max(4, (m.spent / max) * H) }} />
            </span>
            <span className={clsx('mt-2 text-[12px]', picked === i ? 'text-white font-semibold' : 'text-tertiary')}>{m.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** A small card: label, amount, and tiny bars for the last six months. */
function MiniStat({ label, icon, value, values }: { label: string; icon: React.ReactNode; value: string; values: number[] }) {
  const max = Math.max(...values, 1)
  return (
    <Card className="!p-4">
      <span className="flex items-center gap-1.5 text-secondary text-[13px]">{icon}{label}</span>
      <span className="flex items-end justify-between gap-2 mt-2">
        <span className="fp-amount text-white text-[19px] truncate">{value}</span>
        <span className="flex items-end gap-[3px] h-7 shrink-0" aria-hidden>
          {values.map((v, i) => (
            <span key={i} className={clsx('w-[4px] rounded-full', i === values.length - 1 ? 'bg-primary' : 'bg-border')} style={{ height: Math.max(3, (v / max) * 28) }} />
          ))}
        </span>
      </span>
    </Card>
  )
}

/** A ring of the largest categories (five, then the rest), the month's total in the middle. */
function Donut({ parts, total }: { parts: { categoryId: string; amount: number }[]; total: number }) {
  const slices = parts.slice(0, 5).map((p, i) => ({ amount: p.amount, color: CATEGORICAL_DARK[i] }))
  const rest = parts.slice(5).reduce((t, p) => t + p.amount, 0)
  if (rest > 0) slices.push({ amount: rest, color: CHART_OTHER_COLOR })
  const size = 200
  const r = 78
  const c = 2 * Math.PI * r
  const gap = slices.length > 1 ? 4 : 0
  let at = 0
  return (
    <div className="flex justify-center my-4">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`Total spent ${formatCurrency(total)}`}>
        {slices.map((s, i) => {
          const len = (s.amount / total) * c
          const el = (
            <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={26} strokeDasharray={`${Math.max(len - gap, 1)} ${c}`} strokeDashoffset={-at} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          )
          at += len
          return el
        })}
        <text x={size / 2} y={size / 2 + 4} textAnchor="middle" fontSize={22} fontFamily="var(--font-mono)" fill="var(--color-white)">{formatCurrencyCompact(total)}</text>
        <text x={size / 2} y={size / 2 + 24} textAnchor="middle" fontSize={12} fill="var(--color-tertiary)">Total spent</text>
      </svg>
    </div>
  )
}
