import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { differenceInCalendarDays, parseISO, startOfDay } from 'date-fns'
import { Landmark } from 'lucide-react-native'
import { useLoans } from '@shared/hooks/useLiveData'
import { formatCurrency, formatCurrencyCompact } from '@shared/lib/currency'
import { loanStats } from '@shared/lib/loanMath'
import { BigNumber, Card, IconChip, PageHeader, Screen, SectionTitle, Txt, useIsWide } from '@/components/ui'
import { useMonth } from '@/lib/month'
import { GREEN_GRADIENT, useTheme } from '@/theme'

/** Dashboard: six months of income and spending, and what is due soon. */
export default function DashboardScreen() {
  const t = useTheme()
  const wide = useIsWide()
  const m = useMonth()
  const loans = useLoans()
  const [active, setActive] = useState<number | null>(null)

  const months = m.expenseTrend.map((p, i) => ({ label: p.label, full: p.full, spent: p.value, income: m.incomeTrend[i]?.value ?? 0 }))
  const max = Math.max(1, ...months.flatMap((x) => [x.spent, x.income]))
  const focus = active ?? months.length - 1
  const f = months[focus]

  const due = useMemo(() => {
    const today = startOfDay(new Date())
    return (loans ?? [])
      .filter((l) => !l.closed && l.kind === 'borrowed' && l.nextDueDate)
      .map((l) => ({ loan: l, days: differenceInCalendarDays(parseISO(l.nextDueDate!), today), amount: l.emi ?? loanStats(l).emi }))
      .sort((a, b) => a.days - b.days)
  }, [loans])

  const when = (n: number) => (n < 0 ? `${-n} day${n === -1 ? '' : 's'} overdue` : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due in ${n} days`)

  return (
    <Screen>
      <PageHeader title="Dashboard" />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: wide ? 'flex-start' : 'stretch' }}>
        <Card style={{ flex: wide ? 1.6 : undefined }}>
          <Txt size={13} color={t.secondary}>Cash flow · {f?.full}</Txt>
          <View style={{ flexDirection: 'row', gap: 22, marginTop: 8 }}>
            <View>
              <Txt size={12} color={t.tertiary}>Income</Txt>
              <BigNumber size={24} color={t.positive}>{formatCurrency(f?.income ?? 0)}</BigNumber>
            </View>
            <View>
              <Txt size={12} color={t.tertiary}>Spent</Txt>
              <BigNumber size={24}>{formatCurrency(f?.spent ?? 0)}</BigNumber>
            </View>
          </View>
          {/* Bars: income (light) and spending (green), tap a month to see it */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 170, gap: 10, marginTop: 20 }}>
            {months.map((x, i) => (
              <Pressable key={x.label + i} onPress={() => setActive(i)} accessibilityRole="button" accessibilityLabel={`${x.full}: income ${formatCurrency(x.income)}, spent ${formatCurrency(x.spent)}`} style={{ flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, flex: 1 }}>
                  <View style={{ width: 12, height: `${Math.max(4, (x.income / max) * 100)}%`, borderRadius: 6, backgroundColor: t.accentSoft }} />
                  <View style={{ width: 12, height: `${Math.max(4, (x.spent / max) * 100)}%`, borderRadius: 6, overflow: 'hidden', backgroundColor: t.accent + '55' }}>
                    {i === focus && <LinearGradient colors={[...GREEN_GRADIENT].reverse() as unknown as [string, string, ...string[]]} style={{ flex: 1 }} />}
                  </View>
                </View>
                <Txt size={12} weight={i === focus ? 'semibold' : 'regular'} color={i === focus ? t.text : t.tertiary}>{x.label}</Txt>
              </Pressable>
            ))}
          </View>
          <Txt size={12} color={t.tertiary} style={{ marginTop: 10 }}>Highest month: {formatCurrencyCompact(Math.max(...months.map((x) => x.spent), 0))}</Txt>
        </Card>

        <Card style={{ flex: wide ? 1 : undefined }}>
          <SectionTitle>Upcoming payments</SectionTitle>
          {due.length === 0 ? (
            <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 16 }}>Nothing due in the next few weeks.</Txt>
          ) : (
            due.slice(0, 6).map(({ loan, days, amount }) => (
              <View key={loan.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
                <IconChip label={loan.name} size={40}>
                  <Landmark size={17} color={t.secondary} strokeWidth={1.7} />
                </IconChip>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt weight="medium" size={15} numberOfLines={1}>{loan.name}</Txt>
                  <Txt size={12} color={t.tertiary}>Loan EMI</Txt>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Txt weight="semibold" size={15}>{formatCurrency(amount)}</Txt>
                  <Txt size={12} color={days < 0 ? t.danger : days <= 3 ? t.warning : t.tertiary}>{when(days)}</Txt>
                </View>
              </View>
            ))
          )}
        </Card>
      </View>
    </Screen>
  )
}
