import { useMemo } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { format } from 'date-fns'
import { HandHeart, PiggyBank, Settings, ShoppingCart, Sparkles, Target } from 'lucide-react-native'
import { todaySpending, typeBreakdown } from '@shared/lib/analytics'
import { parentMap, topLevelId } from '@shared/lib/categoryTree'
import { formatCurrency } from '@shared/lib/currency'
import { personalOnly, reimbursableIds } from '@shared/lib/reimbursement'
import { monthPlan } from '@shared/lib/stewardship'
import { IconChip, Screen, Txt, useIsWide } from '@/components/ui'
import { BudgetSummaryCard, CategoryTiles, FirstFruitsCard, Heading, LinkAction, QuickRepeat, TrendHero, TypeTile, type Tile } from '@/components/home'
import { TransactionRow, type Txn } from '@/components/rows'
import { useMonth } from '@/lib/month'
import { useTheme } from '@/theme'
import { openSection } from '@/components/section'

/** Home (Expense): the same page as the web app's: quick add, the six-month trend, categories, giving, budgets. */
export default function HomeScreen() {
  const t = useTheme()
  const wide = useIsWide()
  const m = useMonth()
  const today = new Date()

  const tiles: Tile[] = useMemo(() => {
    const parents = parentMap(m.categories)
    const merged = new Map<string, number>()
    for (const e of m.monthExpenses) {
      const top = topLevelId(e.categoryId, parents)
      merged.set(top, (merged.get(top) ?? 0) + e.amount)
    }
    return [...merged.entries()]
      .map(([id, amount]) => ({ category: m.byId.get(id)!, amount }))
      .filter((x) => x.category)
      .sort((a, b) => b.amount - a.amount)
  }, [m.monthExpenses, m.categories, m.byId])
  const breakdown = useMemo(() => typeBreakdown(m.monthExpenses), [m.monthExpenses])
  const own = useMemo(() => personalOnly(m.expenses, reimbursableIds(m.categories)), [m.expenses, m.categories])
  const plan = m.settings ? monthPlan(own, m.allIncomes, today, m.settings) : null
  const recent: Txn[] = useMemo(
    () =>
      [...m.monthExpenses.map((row) => ({ kind: 'expense' as const, row })), ...m.monthIncomes.map((row) => ({ kind: 'income' as const, row }))]
        .sort((a, b) => b.row.date.localeCompare(a.row.date) || b.row.createdAt - a.row.createdAt)
        .slice(0, 8),
    [m.monthExpenses, m.monthIncomes],
  )

  return (
    <Screen maxWidth={wide ? 980 : undefined}>
      {/* Month and shortcuts */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28, marginTop: 4 }}>
        <Txt weight="bold" size={26} style={{ letterSpacing: -0.6, flexShrink: 1 }} numberOfLines={1}>{format(today, 'MMMM yyyy')}</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <IconChip label="Budgets" size={40} onPress={() => openSection('budgets')} style={{ backgroundColor: t.surface }}>
            <Target size={20} color={t.secondary} strokeWidth={1.8} />
          </IconChip>
          <IconChip label="Stewardship" size={40} onPress={() => openSection('stewardship')} style={{ backgroundColor: t.surface }}>
            <HandHeart size={20} color={t.giving} strokeWidth={1.8} />
          </IconChip>
          <IconChip label="Settings" size={44} onPress={() => router.push('/settings')}>
            <Settings size={20} color={t.text} strokeWidth={1.7} />
          </IconChip>
        </View>
      </View>

      <QuickRepeat expenses={m.expenses} categories={m.categories} byId={m.byId} />

      <TrendHero
        income={m.incomeTrend}
        expenses={m.expenseTrend}
        footer={
          <Txt size={13} color="rgba(255,255,255,0.85)" style={{ marginTop: 10 }}>
            Spent today <Txt weight="semibold" size={13} color="#ffffff">{formatCurrency(todaySpending(m.monthExpenses, today))}</Txt>
          </Txt>
        }
      />

      <CategoryTiles tiles={tiles} limit={wide ? 8 : 6} />

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, marginBottom: 28, alignItems: wide ? 'flex-start' : 'stretch' }}>
        {plan && m.settings && (
          <View style={{ flex: wide ? 1 : undefined }}>
            <FirstFruitsCard plan={plan} givingPercent={m.settings.givingPercent} />
          </View>
        )}
        <View style={{ flex: wide ? 1 : undefined }}>
          <BudgetSummaryCard expenses={m.expenses} categories={m.categories} byId={m.byId} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 32 }}>
        <TypeTile label="Giving" icon={<HandHeart size={20} color={t.giving} />} amount={breakdown.giving} pct={breakdown.givingPct} color={t.giving} soft={t.givingSoft} />
        <TypeTile label="Needs" icon={<ShoppingCart size={20} color={t.need} />} amount={breakdown.needs} pct={breakdown.needsPct} color={t.need} soft={t.needSoft} />
        <TypeTile label="Wants" icon={<Sparkles size={20} color={t.want} />} amount={breakdown.wants} pct={breakdown.wantsPct} color={t.want} soft={t.wantSoft} />
        <TypeTile label="Savings" icon={<PiggyBank size={20} color={t.savings} />} amount={breakdown.savings} pct={breakdown.savingsPct} color={t.savings} soft={t.savingsSoft} />
      </View>

      <Heading size={19} action={recent.length > 0 ? <LinkAction label="See all" onPress={() => openSection('transactions')} /> : undefined}>Recent transactions</Heading>
      {recent.length === 0 ? (
        <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 20 }}>
          {m.loading ? 'Loading…' : 'No expenses yet. Tap + to add your first one.'}
        </Txt>
      ) : (
        <View style={{ paddingHorizontal: 4 }}>
          {recent.map((txn, i) => (
            <View key={`${txn.kind}-${txn.row.id}`} style={{ borderTopWidth: i ? 1 : 0, borderColor: t.border, paddingVertical: 2 }}>
              <TransactionRow
                txn={txn}
                byId={m.byId}
                onPress={() => router.push({ pathname: '/add', params: txn.kind === 'income' ? { incomeId: txn.row.id } : { id: txn.row.id } })}
              />
            </View>
          ))}
        </View>
      )}
    </Screen>
  )
}
