import { useMemo, useState } from 'react'
import { Pressable, ScrollView, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { addMonths, format, isSameMonth, parseISO, subMonths } from 'date-fns'
import { ChevronLeft, ChevronRight, Search, Share2, SlidersHorizontal, X, type LucideIcon } from 'lucide-react-native'
import { useBudgetItems, useEffectiveBudgets } from '@shared/hooks/useLiveData'
import { categoryBreakdown, paymentMethodBreakdown, typeBreakdown } from '@shared/lib/analytics'
import { budgetProgress } from '@shared/lib/budgets'
import { parentMap, topLevelId } from '@shared/lib/categoryTree'
import { formatCurrency } from '@shared/lib/currency'
import { PAYMENT_METHODS } from '@shared/lib/paymentIcons'
import { itemsForMonth } from '@shared/lib/planMonth'
import { earnedOnly, reimbursableIds } from '@shared/lib/reimbursement'
import { EXPENSE_TYPE_LABELS, PAYMENT_METHOD_LABELS, type Category, type Expense, type ExpenseType, type PaymentMethod } from '@shared/types'
import { Screen, Txt, NO_OUTLINE, useIsWide } from '@/components/ui'
import { Sheet } from '@/components/kit'
import { CatIcon, GreenFill, V2 } from '@/components/addkit'
import { CategoriesPage, H2, KindDisc, ListRow, OverviewPage, PAY_ICON, Seg } from '@/components/analytics'
import { openSection, type Section } from '@/components/section'
import { SpendExplorer } from '@/components/SpendExplorer'
import { useMonth } from '@/lib/month'
import { FONT } from '@/theme'

type Filters = { categoryId: string | null; type: ExpenseType | null; paymentMethod: PaymentMethod | null }
const NO_FILTERS: Filters = { categoryId: null, type: null, paymentMethod: null }
const FILTER_TYPES: ExpenseType[] = ['giving', 'need', 'want', 'savings']

type Tab = 'overview' | 'categories' | 'explore'

/** Analytics: the same page as the web app's: Overview, Categories and Explore tabs, with search. */
export default function InsightsScreen() {
  const wide = useIsWide()
  const [month, setMonth] = useState(() => new Date())
  const m = useMonth(month)
  const [tab, setTab] = useState<Tab>('overview')
  const [searchOpen, setSearchOpen] = useState(false)
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [filterOpen, setFilterOpen] = useState(false)
  const activeFilters = Object.values(filters).filter(Boolean).length
  const budgets = useEffectiveBudgets(month)
  const allItems = useBudgetItems()

  const list = m.monthExpenses
  const spent = m.spent
  const breakdown = useMemo(() => typeBreakdown(list), [list])
  const pay = useMemo(() => paymentMethodBreakdown(list), [list])
  const parents = useMemo(() => parentMap(m.categories), [m.categories])
  const topCats = useMemo(() => categoryBreakdown(list.map((e) => ({ ...e, categoryId: topLevelId(e.categoryId, parents) }))), [list, parents])

  // Six months of income against spending, ending with the chosen month.
  const months = useMemo(() => {
    const earned = earnedOnly(m.allIncomes)
    return Array.from({ length: 6 }, (_, k) => {
      const mo = subMonths(month, 5 - k)
      const inMo = (d: string) => isSameMonth(parseISO(d), mo)
      return {
        label: format(mo, 'MMM'),
        income: earned.filter((i) => inMo(i.date)).reduce((s, i) => s + i.amount, 0),
        spent: m.ownExpenses.filter((e) => inMo(e.date)).reduce((s, e) => s + e.amount, 0),
      }
    })
  }, [m.allIncomes, m.ownExpenses, month])
  const income = months[5].income

  const overall = useMemo(() => {
    if (!budgets) return null
    const planTotal = (itemsForMonth(allItems ?? [], month) ?? []).reduce((s, i) => s + i.amount, 0)
    return budgetProgress(budgets, m.expenses, month, { parents, reimbursable: reimbursableIds(m.categories), overallLimit: planTotal }).overall
  }, [budgets, allItems, m.expenses, m.categories, month, parents])

  const query = q.trim().toLowerCase()
  // Searching or filtering shows the matching expenses instead of the charts, as on the web.
  const searching = !!query || activeFilters > 0
  const results = useMemo(() => {
    let out = list
    if (filters.categoryId) out = out.filter((e) => e.categoryId === filters.categoryId)
    if (filters.type) out = out.filter((e) => e.type === filters.type)
    if (filters.paymentMethod) out = out.filter((e) => e.paymentMethod === filters.paymentMethod)
    if (query)
      out = out.filter((e) => {
        const c = m.byId.get(e.categoryId)
        return c?.name.toLowerCase().includes(query) || e.notes?.toLowerCase().includes(query) || String(e.amount).includes(query)
      })
    return out
  }, [list, query, filters, m.byId])
  const atNow = isSameMonth(month, new Date())
  const open = (e: Expense) => router.push({ pathname: '/add', params: { id: e.id } })
  const goSection = (key: Section) => (key === 'budgets' ? router.push('/budgets') : key === 'stewardship' ? router.push('/stewardship') : openSection(key))
  const round = (bg: string) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: bg })

  return (
    <Screen maxWidth={wide ? 980 : undefined}>
      <View style={{ gap: 12, marginBottom: 28 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48 }}>
          <Pressable onPress={() => setSearchOpen((v) => !v)} accessibilityRole="button" accessibilityLabel="Search" accessibilityState={{ expanded: searchOpen }} style={round(searchOpen ? V2.green : V2.white)}>
            <Search size={19} color={searchOpen ? V2.white : V2.ink} strokeWidth={1.9} />
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => setMonth((d) => subMonths(d, 1))} accessibilityRole="button" accessibilityLabel="Previous month" style={[round('transparent'), { marginRight: -4 }]}>
              <ChevronLeft size={20} color={V2.ink} />
            </Pressable>
            <Txt weight="semibold" size={17} numberOfLines={1} style={{ textAlign: 'center', minWidth: 124 }}>{format(month, 'MMMM yyyy')}</Txt>
            <Pressable onPress={() => !atNow && setMonth((d) => addMonths(d, 1))} disabled={atNow} accessibilityRole="button" accessibilityLabel="Next month" style={[round('transparent'), { marginLeft: -4 }]}>
              <ChevronRight size={20} color={atNow ? '#76817B' : V2.ink} />
            </Pressable>
          </View>
          <Pressable onPress={() => router.push({ pathname: '/report', params: { month: format(month, 'yyyy-MM') } })} accessibilityRole="button" accessibilityLabel="Share this month" style={round(V2.white)}>
            <Share2 size={19} color={V2.ink} strokeWidth={1.9} />
          </Pressable>
        </View>

        {/* The parts of Analytics: Charts here, the rest open their own page. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 24, alignItems: 'flex-end', height: 50 }} accessibilityLabel="Analytics sections">
          {TABS.map(([key, label]) => {
            const on = key === 'charts'
            return (
              <Pressable key={key} onPress={() => key !== 'charts' && goSection(key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ height: 44, alignItems: 'center', justifyContent: 'flex-end', gap: 7 }}>
                <Txt weight={on ? 'semibold' : 'medium'} size={15} color={on ? V2.ink : V2.muted}>{label}</Txt>
                <View style={{ width: 22, height: 4, borderRadius: 2, backgroundColor: on ? V2.green : 'transparent' }} />
              </Pressable>
            )
          })}
        </ScrollView>

        {searchOpen && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 25, paddingHorizontal: 18, backgroundColor: V2.white }}>
              <Search size={18} color={V2.muted} strokeWidth={1.9} />
              <TextInput
                value={q}
                onChangeText={setQ}
                autoFocus
                placeholder="Category, amount, notes"
                placeholderTextColor="#6F7A73"
                style={[{ flex: 1, fontSize: 16, color: V2.ink, fontFamily: FONT.regular, height: 50 }, NO_OUTLINE]}
                accessibilityLabel="Category, amount, notes"
              />
              {q.length > 0 && (
                <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10}>
                  <X size={17} color={V2.muted} />
                </Pressable>
              )}
            </View>
            <Pressable onPress={() => setFilterOpen(true)} accessibilityRole="button" accessibilityLabel={activeFilters ? `Filters, ${activeFilters} on` : 'Filters'} style={round(V2.white)}>
              <SlidersHorizontal size={19} color={V2.ink} strokeWidth={1.9} />
              {activeFilters > 0 && (
                <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: V2.green, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt weight="semibold" size={11} color={V2.white}>{activeFilters}</Txt>
                </View>
              )}
            </Pressable>
          </View>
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
      </View>

      {searching ? (
        <View style={{ gap: 4 }}>
          <H2>{`${results.length} result${results.length === 1 ? '' : 's'}`}</H2>
          {results.length === 0 ? (
            <Txt size={15} color={V2.muted} style={{ textAlign: 'center', paddingVertical: 24 }}>No matching transactions.</Txt>
          ) : (
            results.map((e) => {
              const c = m.byId.get(e.categoryId)
              return <ListRow key={e.id} icon={<KindDisc category={c} byId={m.byId} />} name={c?.name ?? 'Expense'} sub={[format(parseISO(e.date), 'd MMM'), e.notes].filter(Boolean).join(', ')} amount={`−${formatCurrency(e.amount)}`} onPress={() => open(e)} />
            })
          )}
        </View>
      ) : (
        <>
          {tab === 'overview' && <OverviewPage month={month} own={m.ownExpenses} months={months} spent={spent} income={income} breakdown={breakdown} topCats={topCats} byId={m.byId} />}
          {tab === 'categories' && (m.loading && list.length === 0 ? <Txt size={15} color={V2.muted} style={{ textAlign: 'center', paddingVertical: 40 }}>Loading…</Txt> : <CategoriesPage list={list} spent={spent} topCats={topCats} byId={m.byId} overall={overall} pay={pay} breakdown={breakdown} onSelect={open} />)}
          {tab === 'explore' && <SpendExplorer expenses={m.ownExpenses} month={month} categories={m.categories} onSelect={open} />}
        </>
      )}
      <View style={{ height: 24 }} />

      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filters">
        <View style={{ gap: 22 }}>
          <FilterGroup label="Type">
            {FILTER_TYPES.map((x) => (
              <FilterChip key={x} label={EXPENSE_TYPE_LABELS[x]} on={filters.type === x} onPress={() => setFilters({ ...filters, type: filters.type === x ? null : x })} />
            ))}
          </FilterGroup>
          <FilterGroup label="Payment method">
            {PAYMENT_METHODS.map((x) => (
              <FilterChip key={x} label={PAYMENT_METHOD_LABELS[x]} Icon={PAY_ICON[x]} on={filters.paymentMethod === x} onPress={() => setFilters({ ...filters, paymentMethod: filters.paymentMethod === x ? null : x })} />
            ))}
          </FilterGroup>
          <FilterGroup label="Category">
            {m.categories
              .filter((c) => !c.archived)
              .map((c) => (
                <FilterChip key={c.id} label={c.name} category={c} on={filters.categoryId === c.id} onPress={() => setFilters({ ...filters, categoryId: filters.categoryId === c.id ? null : c.id })} />
              ))}
          </FilterGroup>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={() => setFilters(NO_FILTERS)} disabled={!activeFilters} accessibilityRole="button" style={{ height: 56, paddingHorizontal: 24, borderRadius: 28, backgroundColor: V2.white, alignItems: 'center', justifyContent: 'center' }}>
              <Txt weight="semibold" size={17} color={activeFilters ? V2.ink : V2.disabledText}>Clear</Txt>
            </Pressable>
            <Pressable onPress={() => setFilterOpen(false)} accessibilityRole="button" style={{ flex: 1, height: 56, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
              <GreenFill radius={28} />
              <Txt weight="semibold" size={17} color={V2.white}>Show results</Txt>
            </Pressable>
          </View>
        </View>
      </Sheet>
    </Screen>
  )
}

/** The section tabs of the boards; Charts is this page. */
const TABS: readonly (readonly ['charts' | Exclude<Section, 'overview'>, string])[] = [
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

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Txt weight="medium" size={14} color={V2.muted}>{label}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  )
}

function FilterChip({ label, on, onPress, Icon, category }: { label: string; on: boolean; onPress: () => void; Icon?: LucideIcon; category?: Category }) {
  const fg = on ? V2.white : V2.ink
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={({ pressed }) => ({ height: 44, paddingHorizontal: 15, borderRadius: 22, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: on ? V2.green : V2.white, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      {on && <GreenFill radius={22} />}
      {Icon && <View><Icon size={17} color={fg} strokeWidth={1.8} /></View>}
      {category && <View><CatIcon category={category} size={17} color={fg} /></View>}
      <Txt weight={on ? 'semibold' : 'medium'} size={14} color={fg}>{label}</Txt>
    </Pressable>
  )
}
