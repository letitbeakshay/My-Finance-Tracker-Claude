import { useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { format, parseISO } from 'date-fns'
import { monthKey } from '@shared/lib/planMonth'
import { formatIn, sharing, type SharedFull, type SharedSummary } from '@shared/lib/sharing'
import { BigNumber, Card, HeroCard, Screen, SectionTitle, Txt, useIsWide } from '@/components/ui'
import { BackHeader, Empty, Meter, MonthNav } from '@/components/kit'
import { useTheme } from '@/theme'

/** Someone else's money, read-only: what they shared with you, month by month. */
export default function SharedViewScreen() {
  const t = useTheme()
  const wide = useIsWide()
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>()
  const [month, setMonth] = useState(new Date())
  const [summary, setSummary] = useState<SharedSummary | null>(null)
  const [full, setFull] = useState<SharedFull | null>(null)
  const [error, setError] = useState('')
  const key = monthKey(month)

  useEffect(() => {
    let live = true
    sharing
      .summary(id, key)
      .then((s) => {
        if (!live) return
        // Nothing shared (or no longer shared): the server sends no summary.
        if (!s || typeof s !== 'object' || !('person' in s) || !s.person) {
          setError('Nothing is shared with you here any more.')
          return
        }
        setSummary(s)
        setError('')
        if (s.level === 'full') sharing.full(id).then((f) => live && setFull(f)).catch(() => undefined)
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : 'Could not load this.'))
    return () => {
      live = false
    }
  }, [id, key])

  const money = (n: number) => formatIn(summary?.currency, Number(n) || 0)
  const income = Number(summary?.income ?? 0)
  const spent = Number(summary?.spent ?? 0)
  const topCat = Math.max(1, ...(summary?.categories ?? []).map((c) => Number(c.total)))
  const monthExpenses = useMemo(() => (full?.expenses ?? []).filter((e) => e.date.startsWith(key)).sort((a, b) => b.date.localeCompare(a.date)), [full, key])
  const catName = useMemo(() => new Map((full?.categories ?? []).map((c) => [c.id, c.name])), [full])

  return (
    <Screen maxWidth={980}>
      <BackHeader title={summary?.person.name || name || 'Shared'} />
      <MonthNav month={month} onChange={setMonth} />
      {error ? <Card><Empty>{error}</Empty></Card> : !summary ? <Card><Empty>Loading…</Empty></Card> : (
        <>
          <HeroCard style={{ marginBottom: 16 }}>
            <Txt size={14} color="rgba(255,255,255,0.85)">Spent in {format(month, 'MMMM')}</Txt>
            <BigNumber size={40} color="#ffffff" style={{ marginTop: 8 }}>{money(spent)}</BigNumber>
            <View style={{ flexDirection: 'row', marginTop: 16 }}>
              {[
                ['Income', income],
                ['Given', Number(summary.by_type.giving ?? 0)],
                ['Saved', Number(summary.by_type.savings ?? 0)],
              ].map(([label, v]) => (
                <View key={label as string} style={{ flex: 1 }}>
                  <Txt size={12} color="rgba(255,255,255,0.8)">{label}</Txt>
                  <Txt weight="semibold" size={16} color="#ffffff">{money(v as number)}</Txt>
                </View>
              ))}
            </View>
            <Txt size={12} color="rgba(255,255,255,0.8)" style={{ marginTop: 12 }}>Read-only. You can look; nothing can be changed.</Txt>
          </HeroCard>

          <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: 'flex-start' }}>
            <Card style={{ flex: wide ? 1 : undefined, alignSelf: 'stretch' }}>
              <SectionTitle>Where it went</SectionTitle>
              {summary.categories.length === 0 ? <Empty>Nothing spent this month.</Empty> : summary.categories.map((c) => (
                <View key={c.name} style={{ gap: 6, marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Txt size={14}>{c.name}</Txt>
                    <Txt weight="semibold" size={14}>{money(c.total)}</Txt>
                  </View>
                  <Meter pct={(Number(c.total) / topCat) * 100} color={t.accent} height={6} />
                </View>
              ))}
            </Card>
            {summary.plan.length > 0 && (
              <Card style={{ flex: wide ? 1 : undefined, alignSelf: 'stretch' }}>
                <SectionTitle>Their plan</SectionTitle>
                {summary.plan.map((p) => (
                  <View key={p.name} style={{ gap: 6, marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Txt size={14}>{p.name}</Txt>
                      <Txt size={13} color={t.secondary}>{money(p.spent)} / {money(p.amount)}</Txt>
                    </View>
                    <Meter pct={p.amount > 0 ? (p.spent / p.amount) * 100 : 0} color={p.spent > p.amount ? t.danger : t.positive} height={6} />
                  </View>
                ))}
              </Card>
            )}
          </View>

          {summary.level === 'full' && full && (
            <Card style={{ marginTop: 16 }}>
              <SectionTitle>Every expense</SectionTitle>
              {monthExpenses.length === 0 ? <Empty>No expenses this month.</Empty> : monthExpenses.map((e) => (
                <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderTopWidth: 1, borderColor: t.border }}>
                  <View style={{ flex: 1 }}>
                    <Txt weight="medium" size={14}>{catName.get(e.category_id) ?? 'Expense'}</Txt>
                    <Txt size={12} color={t.tertiary} numberOfLines={1}>{[format(parseISO(e.date), 'd MMM'), e.notes].filter(Boolean).join(' · ')}</Txt>
                  </View>
                  <Txt weight="semibold" size={14}>{money(e.amount)}</Txt>
                </View>
              ))}
            </Card>
          )}
        </>
      )}
    </Screen>
  )
}
