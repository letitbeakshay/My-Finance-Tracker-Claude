import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { format, isSameDay, isSameMonth, parseISO, subDays, subMonths } from 'date-fns'
import { ArrowDownLeft, ArrowDownRight, ArrowRight, ArrowUpRight, HandHeart, LayoutGrid, Plus, Settings, Target } from 'lucide-react-native'
import { todaySpending } from '@shared/lib/analytics'
import { formatCurrency, getCurrency } from '@shared/lib/currency'
import { monthPlan } from '@shared/lib/stewardship'
import { Card, Screen, Txt, useIsWide } from '@/components/ui'
import { ActionTiles, BudgetSummaryCard, FirstFruitsCard, Money, PillTabs, QuickRepeat, StripeBars } from '@/components/home'
import { TransactionRow, type Txn } from '@/components/rows'
import { greeting, useMonth } from '@/lib/month'
import { useAuth } from '@/lib/auth'
import { useTheme } from '@/theme'
import { openSection } from '@/components/section'

/** Home: the same page as the web app's: greeting, the month's total, action tiles, striped spending bars, recent. */
export default function HomeScreen() {
  const t = useTheme()
  const wide = useIsWide()
  const m = useMonth()
  const { name } = useAuth()
  const today = useMemo(() => new Date(), [])
  const own = m.ownExpenses
  const [range, setRange] = useState<'week' | 'months'>('week')

  // The same point last month, so the change is fair early in the month.
  const lastMonthSoFar = useMemo(() => {
    const last = subMonths(today, 1)
    return own.filter((e) => { const d = parseISO(e.date); return isSameMonth(d, last) && d.getDate() <= today.getDate() }).reduce((s, e) => s + e.amount, 0)
  }, [own, today])
  const change = lastMonthSoFar > 0 ? ((m.spent - lastMonthSoFar) / lastMonthSoFar) * 100 : null

  const bars = useMemo(() => {
    if (range === 'week') {
      return Array.from({ length: 7 }, (_, k) => {
        const d = subDays(today, 6 - k)
        return { label: format(d, 'EEE'), value: own.filter((e) => isSameDay(parseISO(e.date), d)).reduce((s, e) => s + e.amount, 0) }
      })
    }
    return Array.from({ length: 6 }, (_, k) => {
      const mo = subMonths(today, 5 - k)
      return { label: format(mo, 'MMM'), value: own.filter((e) => isSameMonth(parseISO(e.date), mo)).reduce((s, e) => s + e.amount, 0) }
    })
  }, [own, today, range])
  const barsTotal = bars.reduce((s, b) => s + b.value, 0)

  const plan = m.settings ? monthPlan(own, m.allIncomes, today, m.settings) : null
  const recent: Txn[] = useMemo(
    () =>
      [...m.expenses.map((row) => ({ kind: 'expense' as const, row })), ...m.allIncomes.map((row) => ({ kind: 'income' as const, row }))]
        .sort((a, b) => b.row.date.localeCompare(a.row.date) || b.row.createdAt - a.row.createdAt)
        .slice(0, 6),
    [m.expenses, m.allIncomes],
  )
  const up = (change ?? 0) > 0

  return (
    <Screen maxWidth={wide ? 980 : undefined}>
      {/* Who you are on the left, a few round buttons on the right. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 28, marginTop: 4 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Txt weight="semibold" size={17} color={t.onPrimary}>{(name?.trim()[0] ?? 'Y').toUpperCase()}</Txt>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={13} color={t.secondary}>{greeting(today)}</Txt>
          <Txt weight="semibold" size={17} numberOfLines={1}>{name?.split(' ')[0] || 'Welcome'}</Txt>
        </View>
        {[
          { label: 'Budgets', Icon: Target, onPress: () => openSection('budgets') },
          { label: 'Stewardship', Icon: HandHeart, onPress: () => openSection('stewardship') },
          { label: 'Settings', Icon: Settings, onPress: () => router.push('/settings') },
        ].map(({ label, Icon, onPress }) => (
          <Pressable key={label} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center', borderWidth: t.scheme === 'dark' ? 1 : 0, borderColor: t.border, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
            <Icon size={19} color={t.text} strokeWidth={1.8} />
          </Pressable>
        ))}
      </View>

      {/* The month's total, large and plain. */}
      <View style={{ marginBottom: 28 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Txt size={14} color={t.secondary}>Spent in {format(today, 'MMMM')}</Txt>
          <View style={{ paddingHorizontal: 8, height: 20, borderRadius: 6, backgroundColor: t.card, justifyContent: 'center' }}>
            <Txt weight="semibold" size={11} color={t.secondary}>{getCurrency().code}</Txt>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 6 }}>
          <Money value={m.spent} size={46} style={{ flexShrink: 1 }} />
          {change !== null && (
            <View style={{ marginBottom: 6, paddingHorizontal: 8, height: 24, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: up ? t.wantSoft : 'rgba(47,138,91,0.12)' }}>
              {up ? <ArrowUpRight size={13} color={t.want} /> : <ArrowDownRight size={13} color={t.positive} />}
              <Txt weight="semibold" size={12} color={up ? t.want : t.positive} style={{ fontVariant: ['tabular-nums'] }}>{Math.abs(change).toFixed(1)}%</Txt>
            </View>
          )}
        </View>
        <Txt size={13} color={t.tertiary} style={{ marginTop: 6 }}>
          Today <Txt weight="medium" size={13} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(todaySpending(m.monthExpenses, today))}</Txt>
          {change !== null ? ' · vs the same day last month' : ''}
        </Txt>
      </View>

      <ActionTiles
        items={[
          { label: 'Expense', icon: (c) => <Plus size={22} color={c} />, onPress: () => router.push('/add'), solid: true },
          { label: 'Income', icon: (c) => <ArrowDownLeft size={22} color={c} />, onPress: () => router.push({ pathname: '/add', params: { kind: 'income' } }) },
          { label: 'Give', icon: (c) => <HandHeart size={22} color={c} />, onPress: () => openSection('stewardship') },
          { label: 'Dashboard', icon: (c) => <LayoutGrid size={22} color={c} />, onPress: () => router.navigate('/dashboard') },
        ]}
      />

      <QuickRepeat expenses={m.expenses} categories={m.categories} byId={m.byId} style={{ marginBottom: 32 }} />

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: wide ? 'flex-start' : 'stretch' }}>
        <View style={{ flex: wide ? 1 : undefined, gap: 16 }}>
          {/* Total spending with striped bars. */}
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flexShrink: 1 }}>
                <Txt size={14} color={t.secondary}>Total spending</Txt>
                <Money value={Math.round(barsTotal)} decimals={false} size={28} style={{ marginTop: 2 }} />
              </View>
              <PillTabs value={range} onChange={setRange} options={[{ value: 'week', label: '7 days' }, { value: 'months', label: '6 months' }]} />
            </View>
            <StripeBars key={range} bars={bars} style={{ marginTop: 12 }} />
          </Card>

          {/* Recent transactions, in a plain list. */}
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <Txt weight="semibold" size={17}>Recent transactions</Txt>
              {recent.length > 0 && (
                <Pressable onPress={() => openSection('transactions')} accessibilityRole="link" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Txt size={14} color={t.secondary}>See all</Txt>
                  <ArrowRight size={15} color={t.secondary} />
                </Pressable>
              )}
            </View>
            {recent.length === 0 ? (
              <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 20 }}>
                {m.loading ? 'Loading…' : 'No expenses yet. Tap Expense to add your first one.'}
              </Txt>
            ) : (
              recent.map((txn) => (
                <TransactionRow
                  key={`${txn.kind}-${txn.row.id}`}
                  txn={txn}
                  byId={m.byId}
                  onPress={() => router.push({ pathname: '/add', params: txn.kind === 'income' ? { incomeId: txn.row.id } : { id: txn.row.id } })}
                />
              ))
            )}
          </Card>
        </View>

        <View style={{ flex: wide ? 1 : undefined, gap: 16 }}>
          {plan && m.settings && <FirstFruitsCard plan={plan} givingPercent={m.settings.givingPercent} />}
          <BudgetSummaryCard expenses={m.expenses} categories={m.categories} byId={m.byId} />
        </View>
      </View>
      <View style={{ height: 24 }} />
    </Screen>
  )
}
