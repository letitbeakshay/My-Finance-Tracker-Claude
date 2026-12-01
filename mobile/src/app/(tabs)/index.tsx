import { useMemo, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { ArrowDownLeft, ArrowUpRight, Eye, EyeOff, Plus, Repeat, TrendingDown, TrendingUp } from 'lucide-react-native'
import { formatCurrency } from '@shared/lib/currency'
import { frequentExpenses } from '@shared/lib/frequent'
import { changePct } from '@shared/lib/trend'
import { BigNumber, Card, GradientCircle, HeroCard, IconChip, Pill, Screen, SectionTitle, Txt, useIsWide } from '@/components/ui'
import { CategoryBadge, TransactionRow, type Txn } from '@/components/rows'
import { useAuth } from '@/lib/auth'
import { greeting, useMonth } from '@/lib/month'
import { GREEN_GRADIENT, useTheme } from '@/theme'
import { LinearGradient } from 'expo-linear-gradient'

/** Home: this month at a glance, quick add from what you add most, and the latest entries. */
export default function HomeScreen() {
  const t = useTheme()
  const wide = useIsWide()
  const { name } = useAuth()
  const m = useMonth()
  const [hidden, setHidden] = useState(false)

  const pct = changePct(m.expenseTrend, m.expenseTrend.length - 1)
  const left = m.income - m.spent
  const frequent = useMemo(() => {
    // The last thing added comes first, then the ones added most often.
    const { last, top } = frequentExpenses(m.expenses, m.categories)
    return last ? [last, ...top.filter((f) => f.key !== last.key)] : top
  }, [m.expenses, m.categories])
  const recent: Txn[] = useMemo(
    () =>
      [...m.monthExpenses.map((row) => ({ kind: 'expense' as const, row })), ...m.monthIncomes.map((row) => ({ kind: 'income' as const, row }))]
        .sort((a, b) => b.row.date.localeCompare(a.row.date) || b.row.createdAt - a.row.createdAt)
        .slice(0, 8),
    [m.monthExpenses, m.monthIncomes],
  )
  const mask = (v: string) => (hidden ? '••••' : v)

  return (
    <Screen>
      {/* Greeting */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <View style={{ width: 46, height: 46, borderRadius: 23, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          <LinearGradient colors={GREEN_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', inset: 0 }} />
          <Txt style={{ zIndex: 1 }} weight="semibold" size={18} color="#ffffff">{(name ?? 'Y')[0].toUpperCase()}</Txt>
        </View>
        <View style={{ flex: 1 }}>
          <Txt size={13} color={t.tertiary}>{greeting()}</Txt>
          <Txt weight="semibold" size={20} numberOfLines={1}>{name?.split(/\s+/)[0] ?? 'Welcome back'}</Txt>
        </View>
      </View>

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16 }}>
        {/* Headline */}
        <HeroCard style={{ flex: wide ? 1.3 : undefined }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt size={14} color="rgba(255,255,255,0.85)">Spent this month</Txt>
            <Pressable onPress={() => setHidden((h) => !h)} accessibilityRole="button" accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'} hitSlop={10}>
              {hidden ? <EyeOff size={18} color="#ffffff" strokeWidth={1.6} /> : <Eye size={18} color="#ffffff" strokeWidth={1.6} />}
            </Pressable>
          </View>
          <BigNumber size={wide ? 50 : 44} color="#ffffff" style={{ marginTop: 12 }}>{mask(formatCurrency(m.spent))}</BigNumber>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {pct != null && Math.abs(pct) <= 300 && (
              <Pill color="#ffffff" bg="rgba(255,255,255,0.18)">
                {pct >= 0 ? <TrendingUp size={13} color="#ffffff" /> : <TrendingDown size={13} color="#ffffff" />}
                <Txt weight="semibold" size={12} color="#ffffff">{Math.abs(pct).toFixed(1)}% vs last month</Txt>
              </Pill>
            )}
            {m.income > 0 && (
              <Pill color="#ffffff" bg="rgba(255,255,255,0.18)">
                <Txt size={12} color="#ffffff">{left < 0 ? 'Over income by ' : 'Left from income '}<Txt weight="semibold" size={12} color="#ffffff">{mask(formatCurrency(Math.abs(left)))}</Txt></Txt>
              </Pill>
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: 22, marginTop: 22 }}>
            <QuickAction label="Expense" primary onPress={() => router.push('/add')} icon={<Plus size={22} color="#ffffff" strokeWidth={1.8} />} />
            <QuickAction label="Income" onPress={() => router.push({ pathname: '/add', params: { kind: 'income' } })} icon={<ArrowDownLeft size={20} color="#ffffff" strokeWidth={1.7} />} />
          </View>
        </HeroCard>

        {/* Income and spending */}
        <View style={{ flexDirection: wide ? 'column' : 'row', gap: 16, flex: wide ? 1 : undefined }}>
          <Stat label="Income" value={mask(formatCurrency(m.income))} pct={changePct(m.incomeTrend, m.incomeTrend.length - 1)} goodWhenUp icon={<ArrowDownLeft size={16} color={t.positive} strokeWidth={1.8} />} />
          <Stat label="Expenses" value={mask(formatCurrency(m.spent))} pct={pct} goodWhenUp={false} icon={<ArrowUpRight size={16} color={t.want} strokeWidth={1.8} />} />
        </View>
      </View>

      {/* Quick add */}
      {frequent.length > 0 && (
        <View style={{ marginTop: 26 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
            <Repeat size={14} color={t.secondary} />
            <Txt size={13} color={t.secondary}>Quick add: tap to repeat</Txt>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {frequent.map((f) => (
              <Pressable
                key={f.key}
                onPress={() => router.push({ pathname: '/add', params: { repeat: f.template.id } })}
                accessibilityRole="button"
                accessibilityLabel={`Add ${f.label} again, ${formatCurrency(f.amount)}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: 14, height: 48, borderRadius: 24, backgroundColor: t.card, borderWidth: 1, borderColor: t.border, opacity: pressed ? 0.8 : 1 })}
              >
                <CategoryBadge category={m.byId.get(f.template.categoryId)} size={36} />
                <View>
                  <Txt weight="semibold" size={14}>{f.label}</Txt>
                  <Txt size={12} color={t.tertiary}>{formatCurrency(f.amount)}</Txt>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Recent */}
      <Card style={{ marginTop: 22 }}>
        <SectionTitle>Recent transactions</SectionTitle>
        {recent.length === 0 ? (
          <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 20 }}>
            {m.loading ? 'Loading…' : 'Nothing recorded this month yet. Tap + to add your first expense.'}
          </Txt>
        ) : (
          recent.map((txn) => <TransactionRow key={`${txn.kind}-${txn.row.id}`} txn={txn} byId={m.byId} />)
        )}
      </Card>
    </Screen>
  )
}

function QuickAction({ label, icon, onPress, primary }: { label: string; icon: React.ReactNode; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ alignItems: 'center', gap: 6, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      {primary ? (
        <GradientCircle size={54}>{icon}</GradientCircle>
      ) : (
        <View style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' }}>{icon}</View>
      )}
      <Txt size={12} color="rgba(255,255,255,0.9)">{label}</Txt>
    </Pressable>
  )
}

function Stat({ label, value, pct, goodWhenUp, icon }: { label: string; value: string; pct: number | null; goodWhenUp: boolean; icon: React.ReactNode }) {
  const t = useTheme()
  const show = pct != null && isFinite(pct) && Math.abs(pct) <= 300
  const good = show && (pct >= 0) === goodWhenUp
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt size={13} color={t.secondary}>{label}</Txt>
        <IconChip label={label} size={34}>{icon}</IconChip>
      </View>
      <BigNumber size={24} style={{ marginTop: 14 }}>{value}</BigNumber>
      {show && (
        <View style={{ marginTop: 8 }}>
          <Pill color={good ? t.positive : t.danger} bg={good ? 'rgba(59,138,77,0.12)' : 'rgba(192,75,59,0.12)'}>{`${pct >= 0 ? '↑' : '↓'} ${Math.abs(pct).toFixed(1)}%`}</Pill>
        </View>
      )}
    </Card>
  )
}
