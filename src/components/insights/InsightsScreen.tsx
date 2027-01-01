import { useEffect, useMemo, useRef, useState } from 'react'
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
import { BudgetsView } from '../budget/BudgetsView'
import { CardsSection, LoansSection, ReimbSection, SavingsSection, StewardSection, TxnsSection } from './sections'
import type { Section } from '../data/SectionNav'
import type { Expense } from '../../types'
import { fill } from '../../lib/tones'

export type AnalyticsSection = 'charts' | Exclude<Section, 'overview'>

interface InsightsScreenProps {
  name?: string
  /** The part of Analytics shown under the tabs. */
  section: AnalyticsSection
  onSection: (section: AnalyticsSection) => void
}

/** The section tabs of the boards; Charts is this page. */
const SECTIONS: readonly (readonly [AnalyticsSection, string])[] = [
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

export function InsightsScreen({ name, section, onSection }: InsightsScreenProps) {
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
  // Future months are only for planning budgets.
  const atNow = section !== 'budgets' && isSameMonth(month, new Date())
  useEffect(() => {
    if (section !== 'budgets' && month > new Date()) setMonth(new Date())
  }, [section, month])
  // The open tab sits second in the scrolling row, after the one before it (as on the boards).
  const navRef = useRef<HTMLElement>(null)
  const firstScroll = useRef(true)
  useEffect(() => {
    const nav = navRef.current
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!nav || !el) return
    const prev = el.previousElementSibling as HTMLElement | null
    nav.scrollTo({ left: Math.max(0, (prev ?? el).offsetLeft - 20), behavior: firstScroll.current ? 'auto' : 'smooth' })
    firstScroll.current = false
  }, [section])

  if (!expenses) return null

  return (
    <div className={clsx("px-5 pt-3 pb-7 flex flex-col", section === "charts" ? "gap-7" : "gap-4")}>
      <div className="flex flex-col gap-3">
        <header className="flex items-center justify-between lg:gap-2.5 h-12">
          <p className="hidden lg:block flex-1 min-w-0 text-[24px] font-semibold tracking-[-0.02em] text-white">{section === 'budgets' || section === 'savings' || section === 'loans' ? SECTIONS.find(([k]) => k === section)?.[1] : 'Analytics'}</p>
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search"
            aria-expanded={searchOpen}
            className="lg:order-1 w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-colors duration-[var(--duration-fast)]"
            style={{ background: searchOpen ? GREEN : fill('#fff'), color: searchOpen ? '#fff' : INK }}
          >
            <Search size={19} strokeWidth={1.9} />
          </button>
          <div className="flex items-center">
            <button type="button" onClick={() => setMonth(subMonths(month, 1))} aria-label="Previous month" className="w-11 h-11 -mr-1 min-[360px]:mr-0 rounded-full flex items-center justify-center text-white">
              <ChevronLeft size={20} />
            </button>
            <h1 className="text-[16px] min-[360px]:text-[17px] font-semibold text-white whitespace-nowrap text-center min-[360px]:min-w-[140px]">{format(month, 'MMMM yyyy')}</h1>
            <button type="button" onClick={() => setMonth(addMonths(month, 1))} disabled={atNow} aria-label="Next month" className="w-11 h-11 -ml-1 min-[360px]:ml-0 rounded-full flex items-center justify-center text-white disabled:text-[var(--i-76817b,#76817b)]">
              <ChevronRight size={20} />
            </button>
          </div>
          <button type="button" onClick={() => setSharing(true)} aria-label="Share this month" className="lg:order-2 w-11 h-11 rounded-full bg-card text-white flex items-center justify-center shrink-0">
            <Share2 size={19} strokeWidth={1.9} />
          </button>
        </header>

        {/* The parts of Analytics: Charts here, the rest open their own page. */}
        <nav ref={navRef} aria-label="Analytics sections" className="flex items-end gap-6 overflow-x-auto md:flex-wrap md:gap-y-0 md:overflow-visible -mx-5 px-5 h-[50px] md:h-auto md:pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SECTIONS.map(([key, label]) => {
            const on = key === section
            return (
              <button
                key={key}
                type="button"
                aria-current={on ? 'page' : undefined}
                onClick={() => onSection(key)}
                className={clsx('flex flex-col items-center justify-end gap-[7px] h-11 shrink-0 text-[15px] whitespace-nowrap', on ? 'font-semibold text-white' : 'font-medium text-secondary')}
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

        {section === 'charts' && (
        <Seg
          label="Charts"
          className="lg:w-[420px]"
          value={tab}
          onChange={setTab}
          options={[
            ['overview', 'Overview'],
            ['categories', 'Categories'],
            ['explore', 'Explore'],
          ]}
        />
        )}
      </div>

      {isFilteringOrSearching ? (
        <section className="flex flex-col gap-1 fp-wide-card">
          <h2 className={H2}>
            {filteredResults.length} result{filteredResults.length === 1 ? '' : 's'}
          </h2>
          {filteredResults.length === 0 ? (
            <p className="text-[15px] text-secondary py-6 text-center">No matching transactions.</p>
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
        section !== 'charts' ? (
          <div key={section} className="fp-step-in">
            {section === 'budgets' && <BudgetsView month={month} />}
            {section === 'stewardship' && <StewardSection month={month} />}
            {section === 'reimbursements' && <ReimbSection />}
            {section === 'transactions' && <TxnsSection month={month} kind="all" />}
            {section === 'income' && <TxnsSection month={month} kind="income" />}
            {section === 'expenses' && <TxnsSection month={month} kind="expense" />}
            {section === 'savings' && <SavingsSection month={month} />}
            {section === 'loans' && <LoansSection />}
            {section === 'accounts' && <CardsSection month={month} />}
          </div>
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
        )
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
