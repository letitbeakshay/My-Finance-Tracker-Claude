import { useMemo, useState } from 'react'
import { addMonths, format, isSameMonth, parseISO, subMonths } from 'date-fns'
import clsx from 'clsx'
import { ChevronLeft, ChevronRight, Search, Share2 } from 'lucide-react'
import { useAllCategories, useAllPaymentAccounts, useBudgetItems, useEffectiveBudgets, useExpenses, useIncomes } from '../../hooks/useLiveData'
import { budgetProgress } from '../../lib/budgets'
import { itemsForMonth } from '../../lib/planMonth'
import { parentMap, topLevelId } from '../../lib/categoryTree'
import { earnedOnly } from '../../lib/reimbursement'
import { formatCurrency } from '../../lib/currency'
import { personalOnly, reimbursableIds } from '../../lib/reimbursement'
import {
  categoryBreakdown,
  filterByMonth,
  paymentMethodBreakdown,
  sum,
  typeBreakdown,
} from '../../lib/analytics'
import { SpendExplorer } from './SpendExplorer'
import { SearchBar } from './SearchBar'
import { FilterSheet, type Filters } from './FilterSheet'
import { TransactionSheet } from './TransactionSheet'
import { OverviewPage, CategoriesPage } from './AnalyticsPages'
import { GREEN, H2, INK, KindDisc, ListRow, Seg } from './v2'
import { MonthReport } from '../report/MonthReport'
import type { Section } from '../data/SectionNav'
import type { Expense } from '../../types'

interface InsightsScreenProps {
  name?: string
  /** Opens another part of Analytics (budgets, stewardship, reimbursements…). */
  onOpenSection: (section: Exclude<Section, 'overview'>) => void
}

/** The section tabs of the boards; Charts is this page. */
const SECTIONS: readonly (readonly ['charts' | Exclude<Section, 'overview'>, string])[] = [
  ['charts', 'Charts'],
  ['budgets', 'Budgets'],
  ['stewardship', 'Stewardship'],
  ['reimbursements', 'Reimbursements'],
  ['transactions', 'Transactions'],
  ['income', 'Income'],
  ['expenses', 'Expenses'],
  ['savings', 'Savings'],
  ['loans', 'Loans'],
  ['accounts', 'Cards & accounts'],
]

type Tab = 'overview' | 'categories' | 'explore'

export function InsightsScreen({ name, onOpenSection }: InsightsScreenProps) {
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
  const [sharing, setSharing] = useState(false)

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
    <div className="px-5 pt-3 pb-7 flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <header className="flex items-center justify-between h-12">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search"
            aria-expanded={searchOpen}
            className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-colors duration-[var(--duration-fast)]"
            style={{ background: searchOpen ? GREEN : '#fff', color: searchOpen ? '#fff' : INK }}
          >
            <Search size={19} strokeWidth={1.9} />
          </button>
          <div className="flex items-center">
            <button type="button" onClick={() => setMonth(subMonths(month, 1))} aria-label="Previous month" className="w-11 h-11 -mr-1 min-[360px]:mr-0 rounded-full flex items-center justify-center text-[#1F2D27]">
              <ChevronLeft size={20} />
            </button>
            <h1 className="text-[16px] min-[360px]:text-[17px] font-semibold text-[#1F2D27] whitespace-nowrap text-center min-[360px]:min-w-[140px]">{format(month, 'MMMM yyyy')}</h1>
            <button type="button" onClick={() => setMonth(addMonths(month, 1))} disabled={atNow} aria-label="Next month" className="w-11 h-11 -ml-1 min-[360px]:ml-0 rounded-full flex items-center justify-center text-[#1F2D27] disabled:text-[#76817B]">
              <ChevronRight size={20} />
            </button>
          </div>
          <button type="button" onClick={() => setSharing(true)} aria-label="Share this month" className="w-11 h-11 rounded-full bg-[#fff] text-[#1F2D27] flex items-center justify-center shrink-0">
            <Share2 size={19} strokeWidth={1.9} />
          </button>
        </header>

        {/* The parts of Analytics: Charts here, the rest open their own page. */}
        <nav aria-label="Analytics sections" className="flex items-end gap-6 overflow-x-auto -mx-5 px-5 h-[50px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SECTIONS.map(([key, label]) => {
            const on = key === 'charts'
            return (
              <button
                key={key}
                type="button"
                aria-current={on ? 'page' : undefined}
                onClick={() => (key === 'charts' ? undefined : onOpenSection(key))}
                className={clsx('flex flex-col items-center justify-end gap-[7px] h-11 shrink-0 text-[15px] whitespace-nowrap', on ? 'font-semibold text-[#1F2D27]' : 'font-medium text-[#5B655F]')}
              >
                <span>{label}</span>
                <span className="w-[22px] h-1 rounded-[2px]" style={{ background: on ? GREEN : 'transparent' }} />
              </button>
            )
          })}
        </nav>

        {searchOpen && (
          <SearchBar value={search} onChange={setSearch} onOpenFilters={() => setFilterOpen(true)} activeFilterCount={activeFilterCount} />
        )}

        <Seg
          label="Charts"
          value={tab}
          onChange={setTab}
          options={[
            ['overview', 'Overview'],
            ['categories', 'Categories'],
            ['explore', 'Explore'],
          ]}
        />
      </div>

      {isFilteringOrSearching ? (
        <section className="flex flex-col gap-1">
          <h2 className={H2}>
            {filteredResults.length} result{filteredResults.length === 1 ? '' : 's'}
          </h2>
          {filteredResults.length === 0 ? (
            <p className="text-[15px] text-[#5B655F] py-6 text-center">No matching transactions.</p>
          ) : (
            <div>
              {filteredResults.map((e) => {
                const c = categoryMap.get(e.categoryId)
                return (
                  <ListRow
                    key={e.id}
                    icon={<KindDisc category={c} byId={categoryMap} />}
                    name={c?.name ?? 'Expense'}
                    sub={[format(parseISO(e.date), 'd MMM'), e.notes].filter(Boolean).join(', ')}
                    amount={`−${formatCurrency(e.amount)}`}
                    onClick={() => setSelected(e)}
                  />
                )
              })}
            </div>
          )}
        </section>
      ) : (
        <div key={tab} className="fp-step-in">
          {tab === 'overview' && (
            <OverviewPage month={month} monthExpenses={monthExpenses} personal={personal} months={months} spent={spent} income={income} breakdown={breakdown} topCats={topCats} categoryMap={categoryMap} />
          )}
          {tab === 'categories' && (
            <CategoriesPage monthExpenses={monthExpenses} spent={spent} topCats={topCats} categoryMap={categoryMap} overall={overall} payBreakdown={payBreakdown} breakdown={breakdown} onSelect={setSelected} />
          )}
          {tab === 'explore' && <SpendExplorer expenses={personal} month={month} categories={categories ?? []} accounts={accounts ?? []} onSelect={setSelected} />}
        </div>
      )}

      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} categories={categories ?? []} filters={filters} onChange={setFilters} />
      <TransactionSheet
        expense={selected}
        category={selected ? categoryMap.get(selected.categoryId) : undefined}
        account={selected?.accountId ? accountMap.get(selected.accountId) : undefined}
        onClose={() => setSelected(null)}
      />
      {sharing && <MonthReport name={name} month={month} onClose={() => setSharing(false)} />}
    </div>
  )
}
