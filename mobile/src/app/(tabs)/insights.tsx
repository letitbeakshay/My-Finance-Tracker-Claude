import { useMemo } from 'react'
import { View } from 'react-native'
import { format } from 'date-fns'
import { formatCurrency } from '@shared/lib/currency'
import type { ExpenseType } from '@shared/types'
import { BigNumber, Card, PageHeader, Screen, SectionTitle, Txt, useIsWide } from '@/components/ui'
import { CategoryBadge } from '@/components/rows'
import { useMonth } from '@/lib/month'
import { useTheme, type Theme } from '@/theme'

const TYPES: { key: ExpenseType; label: string; color: (t: Theme) => string }[] = [
  { key: 'need', label: 'Needs', color: (t) => t.need },
  { key: 'want', label: 'Wants', color: (t) => t.want },
  { key: 'savings', label: 'Savings', color: (t) => t.savings },
  { key: 'giving', label: 'Giving', color: (t) => t.giving },
]

/** Insights: where this month's money went, by type and by category. */
export default function InsightsScreen() {
  const t = useTheme()
  const wide = useIsWide()
  const m = useMonth()

  const byType = useMemo(() => {
    const out: Record<ExpenseType, number> = { need: 0, want: 0, savings: 0, giving: 0 }
    for (const e of m.monthExpenses) out[e.type] += e.amount
    return out
  }, [m.monthExpenses])

  const top = useMemo(() => {
    const sums = new Map<string, number>()
    for (const e of m.monthExpenses) {
      const c = m.byId.get(e.categoryId)
      const key = c?.parentId ?? e.categoryId
      sums.set(key, (sums.get(key) ?? 0) + e.amount)
    }
    return [...sums.entries()].map(([id, amount]) => ({ category: m.byId.get(id), amount })).sort((a, b) => b.amount - a.amount).slice(0, 8)
  }, [m.monthExpenses, m.byId])
  const max = Math.max(1, ...top.map((x) => x.amount))
  const unnecessary = m.monthExpenses.filter((e) => e.pleasesGod === false)

  return (
    <Screen>
      <PageHeader title={format(new Date(), 'MMMM yyyy')} />

      <Card style={{ marginBottom: 16 }}>
        <Txt size={13} color={t.secondary}>Total spent</Txt>
        <BigNumber size={38} style={{ marginTop: 8 }}>{formatCurrency(m.spent)}</BigNumber>
        {/* One bar split by type */}
        <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: t.surface, marginTop: 16 }}>
          {TYPES.map((x) => (byType[x.key] > 0 ? <View key={x.key} style={{ flex: byType[x.key], backgroundColor: x.color(t) }} /> : null))}
        </View>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        {TYPES.map((x) => (
          <Card key={x.key} style={{ flexBasis: wide ? '23%' : '47%', flexGrow: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: x.color(t) }} />
              <Txt size={13} color={t.secondary}>{x.label}</Txt>
            </View>
            <BigNumber size={22} color={x.color(t)} style={{ marginTop: 10 }}>{formatCurrency(byType[x.key])}</BigNumber>
          </Card>
        ))}
      </View>

      <Card style={{ marginBottom: 16 }}>
        <SectionTitle>Top categories</SectionTitle>
        {top.length === 0 ? (
          <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 16 }}>Nothing spent this month yet.</Txt>
        ) : (
          top.map(({ category, amount }) => (
            <View key={category?.id ?? 'other'} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
              <CategoryBadge category={category} size={38} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Txt weight="medium" size={14}>{category?.name ?? 'Other'}</Txt>
                  <Txt weight="semibold" size={14}>{formatCurrency(amount)}</Txt>
                </View>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: t.surface, overflow: 'hidden' }}>
                  <View style={{ width: `${(amount / max) * 100}%`, height: '100%', borderRadius: 3, backgroundColor: t.accent }} />
                </View>
              </View>
            </View>
          ))
        )}
      </Card>

      <Card>
        <SectionTitle>Is this expense necessary?</SectionTitle>
        <Txt size={14} color={t.secondary}>
          {unnecessary.length === 0
            ? 'Everything you marked this month was necessary. Well stewarded.'
            : `${unnecessary.length} ${unnecessary.length === 1 ? 'entry' : 'entries'} marked not necessary, ${formatCurrency(unnecessary.reduce((s, e) => s + e.amount, 0))} in all.`}
        </Txt>
      </Card>
    </Screen>
  )
}
