import { useMemo, useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { addMonths, format, isSameMonth, parseISO, subMonths } from 'date-fns'
import Svg, { Circle, Text as SvgText } from 'react-native-svg'
import { ArrowDownLeft, ArrowUpRight, Banknote, Check, ChevronLeft, ChevronRight, CreditCard, Landmark, ListFilter, PiggyBank, Search, Settings, Smartphone, Sprout, TriangleAlert, Wallet, X } from 'lucide-react-native'
import { useBudgetItems, useEffectiveBudgets } from '@shared/hooks/useLiveData'
import { categoryBreakdown, paymentMethodBreakdown, regretExpenses, typeBreakdown } from '@shared/lib/analytics'
import { budgetProgress } from '@shared/lib/budgets'
import { parentMap, topLevelId } from '@shared/lib/categoryTree'
import { formatCurrency, formatCurrencyCompact } from '@shared/lib/currency'
import { PAYMENT_METHODS } from '@shared/lib/paymentIcons'
import { itemsForMonth } from '@shared/lib/planMonth'
import { earnedOnly, reimbursableIds } from '@shared/lib/reimbursement'
import { EXPENSE_TYPE_LABELS, PAYMENT_METHOD_LABELS, type Expense, type ExpenseType, type PaymentMethod } from '@shared/types'
import { Button, Card, Screen, Txt, NO_OUTLINE, useIsWide } from '@/components/ui'
import { Choice, ChoiceRow, Meter, Sheet } from '@/components/kit'
import { CategoryBadgeIcon, Hatch, PillTabs } from '@/components/home'
import { SpendExplorer } from '@/components/SpendExplorer'
import { TransactionRow } from '@/components/rows'
import { useMonth } from '@/lib/month'
import { FONT, useTheme } from '@/theme'

const PAY_ICON: Record<PaymentMethod, typeof Check> = { upi: Smartphone, credit_card: CreditCard, debit_card: CreditCard, cash: Banknote, bank_transfer: Landmark, wallet: Wallet }

type Filters = { categoryId: string | null; type: ExpenseType | null; paymentMethod: PaymentMethod | null }
const NO_FILTERS: Filters = { categoryId: null, type: null, paymentMethod: null }
const FILTER_TYPES: ExpenseType[] = ['giving', 'need', 'want', 'savings']

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  const t = useTheme()
  return (
    <View>
      <Txt weight="medium" size={13} color={t.secondary} style={{ marginBottom: 10 }}>{label}</Txt>
      <ChoiceRow>{children}</ChoiceRow>
    </View>
  )
}

type Tab = 'overview' | 'categories' | 'explore'

/** Analytics: the same page as the web app's: Overview, Categories and Explore tabs, with search. */
export default function InsightsScreen() {
  const t = useTheme()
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
  const regrets = useMemo(() => regretExpenses(list), [list])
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
  const kept = income - spent
  const keptPct = income > 0 ? Math.round((kept / income) * 100) : null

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
  const roundBtn = (on: boolean) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: on ? t.primary : t.card, borderWidth: t.scheme === 'dark' && !on ? 1 : 0, borderColor: t.border })

  const overview = (
    <View style={{ gap: 12 }}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt weight="semibold" size={17}>Income vs expenses</Txt>
          <Txt size={13} color={t.tertiary}>6 months</Txt>
        </View>
        <PairBars months={months} />
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 12, height: 12, borderRadius: 4, overflow: 'hidden' }}><Hatch /></View>
            <Txt size={12} color={t.secondary}>Income</Txt>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: t.primary }} />
            <Txt size={12} color={t.secondary}>Spent</Txt>
          </View>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <MiniStat label="Income" Icon={ArrowDownLeft} value={income} values={months.map((x) => x.income)} />
        <MiniStat label="Expenses" Icon={ArrowUpRight} value={spent} values={months.map((x) => x.spent)} />
      </View>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
          <PiggyBank size={18} color={t.text} />
        </View>
        <Txt size={14} color={t.secondary} style={{ flex: 1 }}>Kept from income</Txt>
        <Txt size={22} color={kept < 0 ? t.danger : t.positive} style={{ fontFamily: FONT.mono, letterSpacing: -0.8 }}>{keptPct === null ? '—' : `${keptPct}%`}</Txt>
      </Card>

      <Card>
        <Txt weight="semibold" size={17} style={{ marginBottom: 8 }}>Where it went</Txt>
        {([
          ['Needs', breakdown.needs, breakdown.needsPct, t.need],
          ['Wants', breakdown.wants, breakdown.wantsPct, t.want],
          ['Savings', breakdown.savings, breakdown.savingsPct, t.savings],
          ['Giving', breakdown.giving, breakdown.givingPct, t.giving],
        ] as const).map(([label, amount, pct, color], i) => (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: t.border }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
            <Txt size={15} color={t.secondary} style={{ flex: 1 }}>{label}</Txt>
            <Txt size={13} color={t.tertiary} style={{ width: 40, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{Math.round(pct)}%</Txt>
            <Txt weight="medium" size={15} style={{ minWidth: 100, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{formatCurrency(amount)}</Txt>
          </View>
        ))}
      </Card>

      <Card>
        <Txt weight="semibold" size={17} style={{ marginBottom: 4 }}>Top categories</Txt>
        {topCats.length === 0 && <Txt size={14} color={t.tertiary} style={{ paddingVertical: 16 }}>Nothing spent this month yet.</Txt>}
        {topCats.slice(0, 5).map((x) => {
          const c = m.byId.get(x.categoryId)
          return (
            <View key={x.categoryId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
                <CategoryBadgeIcon category={c} color={t.onPrimary} size={17} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Txt size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{c?.name ?? 'Other'}</Txt>
                  <Txt weight="medium" size={15} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(x.amount)}</Txt>
                </View>
                <View style={{ height: 8, marginTop: 6, borderRadius: 4, overflow: 'hidden' }}>
                  <Hatch />
                  <View style={{ height: '100%', width: `${spent ? (x.amount / spent) * 100 : 0}%`, borderRadius: 4, backgroundColor: t.primary }} />
                </View>
              </View>
            </View>
          )
        })}
      </Card>
    </View>
  )

  const cats = list.length === 0 ? (
    <Txt size={15} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 40 }}>{m.loading ? 'Loading…' : 'No expenses this month yet.'}</Txt>
  ) : (
    <View style={{ flexDirection: wide ? 'row' : 'column', gap: 12, alignItems: wide ? 'flex-start' : 'stretch' }}>
      <View style={{ flex: wide ? 1 : undefined, gap: 12 }}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt weight="semibold" size={17}>Your spending</Txt>
            <Txt size={13} color={t.tertiary}>{format(month, 'MMM yyyy')}</Txt>
          </View>
          <Donut parts={topCats} total={spent} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, columnGap: 16 }}>
            {topCats.slice(0, 5).map((x, i) => {
              const isRest = i === 4 && topCats.length > 5
              const amount = isRest ? topCats.slice(4).reduce((s, y) => s + y.amount, 0) : x.amount
              return (
                <View key={x.categoryId} style={{ width: '46%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: isRest ? t.chartOther : sliceColor(t, i) }} />
                  <Txt size={13} color={t.secondary} numberOfLines={1} style={{ flex: 1 }}>{isRest ? 'Others' : m.byId.get(x.categoryId)?.name ?? 'Other'}</Txt>
                  <Txt weight="medium" size={13} style={{ fontVariant: ['tabular-nums'] }}>{Math.round((amount / spent) * 100)}%</Txt>
                </View>
              )
            })}
          </View>
        </Card>

        {overall && (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: overall.status === 'over' ? t.wantSoft : 'rgba(47,138,91,0.12)' }}>
              {overall.status === 'over' ? <TriangleAlert size={18} color={t.want} /> : <Sprout size={18} color={t.positive} />}
            </View>
            <View style={{ flex: 1 }}>
              <Txt weight="semibold" size={15}>
                {overall.status === 'over' ? `You are ${Math.abs(100 - overall.pct)}% over your plan` : `You are ${Math.max(0, 100 - overall.pct)}% under your plan`}
              </Txt>
              <Txt size={13} color={t.secondary}>{formatCurrency(overall.spent)} of {formatCurrency(overall.limit)} this month</Txt>
            </View>
          </Card>
        )}
        <PaymentMethods pay={pay} />
      </View>

      <View style={{ flex: wide ? 1 : undefined, gap: 12 }}>
        {regrets.length > 0 && (
          <Card>
            <Txt weight="semibold" size={17}>Things you may regret</Txt>
            <Txt size={13} color={t.secondary} style={{ marginBottom: 4, marginTop: 2 }}>Large “want” purchases this month</Txt>
            {regrets.map((e) => <TransactionRow key={e.id} txn={{ kind: 'expense', row: e }} byId={m.byId} onPress={() => open(e)} />)}
          </Card>
        )}
        <Necessary list={list} />
        <Card>
          <Txt weight="semibold" size={17} style={{ marginBottom: 16 }}>Monthly summary</Txt>
          {(() => {
            const items = [
              { label: 'Giving', pct: breakdown.givingPct, color: t.giving },
              { label: 'Needs', pct: breakdown.needsPct, color: t.need },
              { label: 'Wants', pct: breakdown.wantsPct, color: t.want },
              { label: 'Savings', pct: breakdown.savingsPct, color: t.savings },
            ]
            return (
              <>
                <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: t.surface, marginBottom: 16 }}>
                  {items.map((x) => <View key={x.label} style={{ width: `${x.pct}%`, backgroundColor: x.color }} />)}
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  {items.map((x) => (
                    <View key={x.label} style={{ alignItems: 'center', gap: 4 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: x.color }} />
                      <Txt size={18} style={{ fontFamily: FONT.mono }}>{x.pct}%</Txt>
                      <Txt size={12} color={t.secondary}>{x.label}</Txt>
                    </View>
                  ))}
                </View>
              </>
            )
          })()}
        </Card>
      </View>
    </View>
  )

  return (
    <Screen maxWidth={wide ? 980 : undefined}>
      {/* Header: search, the title, settings. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, marginTop: 4 }}>
        <Pressable onPress={() => setSearchOpen((v) => !v)} accessibilityRole="button" accessibilityLabel="Search" accessibilityState={{ expanded: searchOpen }} style={roundBtn(searchOpen)}>
          <Search size={18} color={searchOpen ? t.onPrimary : t.text} />
        </Pressable>
        <Txt weight="semibold" size={20}>Analytics</Txt>
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Settings" style={roundBtn(false)}>
          <Settings size={18} color={t.text} strokeWidth={1.8} />
        </Pressable>
      </View>

      {/* Month, as a small switcher. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginBottom: 16 }}>
        <Pressable onPress={() => setMonth((d) => subMonths(d, 1))} accessibilityRole="button" accessibilityLabel="Previous month" hitSlop={8} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronLeft size={18} color={t.tertiary} />
        </Pressable>
        <Txt weight="medium" size={15} style={{ minWidth: 150, textAlign: 'center' }}>{format(month, 'MMMM yyyy')}</Txt>
        <Pressable onPress={() => !atNow && setMonth((d) => addMonths(d, 1))} disabled={atNow} accessibilityRole="button" accessibilityLabel="Next month" hitSlop={8} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: atNow ? 0.3 : 1 }}>
          <ChevronRight size={18} color={t.tertiary} />
        </Pressable>
      </View>

      {searchOpen && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: t.card, borderWidth: t.scheme === 'dark' ? 1 : 0, borderColor: t.border }}>
            <Search size={17} color={t.tertiary} />
            <TextInput
              value={q}
              onChangeText={setQ}
              autoFocus
              placeholder="Search category, amount, notes…"
              placeholderTextColor={t.tertiary}
              style={[{ flex: 1, fontSize: 15, color: t.text, fontFamily: FONT.regular }, NO_OUTLINE]}
              accessibilityLabel="Search this month's expenses"
            />
            {q.length > 0 && (
              <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
                <X size={17} color={t.tertiary} />
              </Pressable>
            )}
          </View>
          <Pressable onPress={() => setFilterOpen(true)} accessibilityRole="button" accessibilityLabel="Filters" style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
            <ListFilter size={18} color={t.secondary} />
            {activeFilters > 0 && (
              <View style={{ position: 'absolute', top: -2, right: -2, width: 16, height: 16, borderRadius: 8, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Txt weight="bold" size={10} color={t.onPrimary}>{activeFilters}</Txt>
              </View>
            )}
          </Pressable>
        </View>
      )}

      {searching ? (
        <View>
          <Txt weight="semibold" size={17} style={{ marginBottom: 4 }}>{results.length} result{results.length === 1 ? '' : 's'}</Txt>
          {results.length === 0 ? (
            <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 24 }}>No matching transactions.</Txt>
          ) : (
            results.map((e, i) => (
              <View key={e.id} style={{ borderTopWidth: i ? 1 : 0, borderColor: t.border }}>
                <TransactionRow txn={{ kind: 'expense', row: e }} byId={m.byId} onPress={() => open(e)} />
              </View>
            ))
          )}
        </View>
      ) : (
        <>
          <PillTabs
            value={tab}
            onChange={setTab}
            options={[{ value: 'overview', label: 'Overview' }, { value: 'categories', label: 'Categories' }, { value: 'explore', label: 'Explore' }]}
            style={{ alignSelf: 'stretch', backgroundColor: t.card, marginBottom: 20 }}
            fill
          />
          {tab === 'overview' && overview}
          {tab === 'categories' && cats}
          {tab === 'explore' && <SpendExplorer expenses={m.ownExpenses} month={month} categories={m.categories} onSelect={open} />}
        </>
      )}
      <View style={{ height: 24 }} />
      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filters">
        <FilterGroup label="Type">
          {FILTER_TYPES.map((x) => (
            <Choice key={x} label={EXPENSE_TYPE_LABELS[x]} active={filters.type === x} onPress={() => setFilters({ ...filters, type: filters.type === x ? null : x })} />
          ))}
        </FilterGroup>
        <FilterGroup label="Payment Method">
          {PAYMENT_METHODS.map((x) => {
            const Icon = PAY_ICON[x]
            return <Choice key={x} label={PAYMENT_METHOD_LABELS[x]} icon={<Icon size={15} color={t.secondary} />} active={filters.paymentMethod === x} onPress={() => setFilters({ ...filters, paymentMethod: filters.paymentMethod === x ? null : x })} />
          })}
        </FilterGroup>
        <FilterGroup label="Category">
          {m.categories.filter((c) => !c.archived).map((c) => (
            <Choice key={c.id} label={c.name} icon={<CategoryBadgeIcon category={c} color={t.secondary} size={15} />} active={filters.categoryId === c.id} onPress={() => setFilters({ ...filters, categoryId: filters.categoryId === c.id ? null : c.id })} />
          ))}
        </FilterGroup>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button variant="secondary" title="Clear" onPress={() => setFilters(NO_FILTERS)} style={{ flex: 1 }} />
          <Button title="Apply" onPress={() => setFilterOpen(false)} style={{ flex: 1 }} />
        </View>
      </Sheet>
    </Screen>
  )
}

/** Category slice colours: the theme's chart colours, then the "others" grey. */
function sliceColor(t: ReturnType<typeof useTheme>, i: number) {
  return t.chart[i] ?? t.chartOther
}

/** Income (hatched) and spending (solid) side by side for each month; tap a month to see both amounts. */
function PairBars({ months }: { months: { label: string; income: number; spent: number }[] }) {
  const t = useTheme()
  const [picked, setPicked] = useState(months.length - 1)
  const max = Math.max(...months.flatMap((x) => [x.income, x.spent]), 1)
  const H = 140
  const p = months[picked]
  return (
    <View style={{ marginTop: 16, marginBottom: 12 }}>
      <Txt size={13} color={t.secondary} style={{ height: 24, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
        {p.label}: <Txt weight="medium" size={13}>{formatCurrency(p.income)}</Txt> in · <Txt weight="medium" size={13}>{formatCurrency(p.spent)}</Txt> out
      </Txt>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: H + 26 }}>
        {months.map((x, i) => {
          const on = picked === i
          return (
            <Pressable key={x.label + i} onPress={() => setPicked(i)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${x.label}: income ${formatCurrency(x.income)}, spent ${formatCurrency(x.spent)}`} style={{ flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end' }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, width: '100%', justifyContent: 'center' }}>
                <View style={{ width: '40%', maxWidth: 16, height: Math.max(4, (x.income / max) * H), borderRadius: 6, overflow: 'hidden', opacity: on ? 1 : 0.6 }}><Hatch /></View>
                <View style={{ width: '40%', maxWidth: 16, height: Math.max(4, (x.spent / max) * H), borderRadius: 6, backgroundColor: t.primary, opacity: on ? 1 : 0.35 }} />
              </View>
              <Txt weight={on ? 'semibold' : 'regular'} size={12} color={on ? t.text : t.tertiary} style={{ marginTop: 8 }}>{x.label}</Txt>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

/** A small card: label, amount, and tiny bars for the last six months. */
function MiniStat({ label, Icon, value, values }: { label: string; Icon: typeof Check; value: number; values: number[] }) {
  const t = useTheme()
  const max = Math.max(...values, 1)
  return (
    <Card style={{ flex: 1, padding: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon size={15} color={t.secondary} />
        <Txt size={13} color={t.secondary}>{label}</Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
        <Txt size={19} numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1, fontFamily: FONT.mono, letterSpacing: -0.7 }}>{formatCurrency(value)}</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 28 }}>
          {values.map((v, i) => <View key={i} style={{ width: 4, borderRadius: 2, height: Math.max(3, (v / max) * 28), backgroundColor: i === values.length - 1 ? t.primary : t.border }} />)}
        </View>
      </View>
    </Card>
  )
}

/** A ring of the largest categories (four, then the rest), the month's total in the middle. */
function Donut({ parts, total }: { parts: { categoryId: string; amount: number }[]; total: number }) {
  const t = useTheme()
  const slices = parts.slice(0, 4).map((p, i) => ({ amount: p.amount, color: sliceColor(t, i) }))
  const rest = parts.slice(4).reduce((s, p) => s + p.amount, 0)
  if (rest > 0) slices.push({ amount: rest, color: t.chartOther })
  const size = 200
  const r = 78
  const c = 2 * Math.PI * r
  const gap = slices.length > 1 ? 4 : 0
  const lens = slices.map((s) => (s.amount / (total || 1)) * c)
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0))
  return (
    <View style={{ alignItems: 'center', marginVertical: 16 }} accessibilityLabel={`Total spent ${formatCurrency(total)}`}>
      <Svg width={size} height={size}>
        {slices.map((s, i) => (
          <Circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={26} strokeDasharray={`${Math.max(lens[i] - gap, 1)} ${c}`} strokeDashoffset={-starts[i]} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ))}
        <SvgText x={size / 2} y={size / 2 + 4} textAnchor="middle" fontSize={22} fontFamily={FONT.mono} fill={t.text}>{formatCurrencyCompact(total)}</SvgText>
        <SvgText x={size / 2} y={size / 2 + 24} textAnchor="middle" fontSize={12} fontFamily={FONT.regular} fill={t.tertiary}>Total spent</SvgText>
      </Svg>
    </View>
  )
}

/* ------------------------------------------------------------------ Parts */

function PaymentMethods({ pay }: { pay: { method: PaymentMethod; amount: number }[] }) {
  const t = useTheme()
  if (pay.length === 0) return null
  const max = Math.max(...pay.map((b) => b.amount)) || 1
  return (
    <Card>
      <Txt weight="semibold" size={17} style={{ marginBottom: 16 }}>Payment methods</Txt>
      <View style={{ gap: 16 }}>
        {pay.map((b, i) => {
          const Icon = PAY_ICON[b.method]
          return (
            <View key={b.method}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon size={14} color={t.text} />
                  <Txt weight="medium" size={14}>{PAYMENT_METHOD_LABELS[b.method]}</Txt>
                </View>
                <Txt size={13} color={t.secondary} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(b.amount)}</Txt>
              </View>
              <Meter pct={(b.amount / max) * 100} color={t.chart[i % t.chart.length]} />
            </View>
          )
        })}
      </View>
    </Card>
  )
}

function Necessary({ list }: { list: Expense[] }) {
  const t = useTheme()
  const sum = (xs: typeof list) => xs.reduce((s, e) => s + e.amount, 0)
  const yes = sum(list.filter((e) => e.pleasesGod === true))
  const no = sum(list.filter((e) => e.pleasesGod === false))
  const unanswered = sum(list.filter((e) => e.pleasesGod === undefined))
  const answered = yes + no
  const total = yes + no + unanswered || 1
  return (
    <Card>
      <Txt weight="semibold" size={17}>Necessary spending</Txt>
      <Txt size={12} color={t.tertiary} style={{ marginBottom: 16 }}>What you said about each expense this month</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
        <Txt size={28} style={{ fontFamily: FONT.mono, letterSpacing: -1 }}>{answered > 0 ? `${Math.round((yes / answered) * 100)}%` : '—'}</Txt>
        <Txt size={14} color={t.secondary} style={{ flex: 1 }}>of answered spending was necessary</Txt>
      </View>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: t.surface, marginBottom: 12 }}>
        <View style={{ width: `${(yes / total) * 100}%`, backgroundColor: t.positive }} />
        <View style={{ width: `${(no / total) * 100}%`, backgroundColor: t.danger }} />
      </View>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Check size={15} color={t.positive} strokeWidth={2.6} /><Txt weight="medium" size={13} color={t.positive}>Necessary</Txt></View>
          <Txt size={13}>{formatCurrency(yes)}</Txt>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><X size={15} color={t.danger} strokeWidth={2.6} /><Txt weight="medium" size={13} color={t.danger}>Not necessary</Txt></View>
          <Txt size={13}>{formatCurrency(no)}</Txt>
        </View>
        {unanswered > 0 && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt size={13} color={t.tertiary}>Not answered (older expenses)</Txt>
            <Txt size={13} color={t.tertiary}>{formatCurrency(unanswered)}</Txt>
          </View>
        )}
      </View>
    </Card>
  )
}
