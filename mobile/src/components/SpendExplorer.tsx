import { useEffect, useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { Circle, Line as SvgLine, Path, Text as SvgText } from 'react-native-svg'
import { ArrowDownRight, ArrowUpRight, ChartColumn, ChartPie, ChartSpline, Landmark, Wallet } from 'lucide-react-native'
import { useAllPaymentAccounts } from '@shared/hooks/useLiveData'
import { categoryPath, parentMap, topLevelId } from '@shared/lib/categoryTree'
import { formatCurrency, formatCurrencyCompact } from '@shared/lib/currency'
import {
  BEFORE_LABEL,
  PERIODS,
  PERIOD_LABEL,
  average,
  buckets,
  byDay,
  groupRows,
  inRange,
  paidWithKey,
  periodRange,
  runningTotals,
  type GroupBy,
  type Period,
} from '@shared/lib/explorer'
import { PAYMENT_METHOD_LABELS, type Category, type Expense, type PaymentMethod } from '@shared/types'
import { Txt } from '@/components/ui'
import { GreenFill, V2 } from '@/components/addkit'
import { ACard, KindDisc, ListRow, PAY_ICON, PayDisc, ringColor, ringOther, Ring, Seg } from '@/components/analytics'
import { FONT } from '@/theme'
import { fill, ink } from '@shared/lib/tones'

type Mode = 'line' | 'bar' | 'ring'
const W = 340
const H = 190

/**
 * One place to explore spending, the same as the web app's: a line, bars or a ring over a week, a month,
 * six months, a year or all time; then by category, by what paid for it, or one transaction at a time.
 */
export function SpendExplorer({ expenses, month, categories, onSelect }: { expenses: Expense[]; month: Date; categories: Category[]; onSelect: (e: Expense) => void }) {
  const accounts = useAllPaymentAccounts()
  const [mode, setMode] = useState<Mode>('bar')
  const [period, setPeriod] = useState<Period>('1M')
  const [group, setGroup] = useState<GroupBy>('category')
  const [picked, setPicked] = useState<{ by: GroupBy; key: string } | null>(null)
  const [showAll, setShowAll] = useState(false)

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const accountMap = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a])), [accounts])
  const parents = useMemo(() => parentMap(categories), [categories])

  const filtered = useMemo(() => {
    if (!picked) return expenses
    return expenses.filter((e) => (picked.by === 'category' ? topLevelId(e.categoryId, parents) : paidWithKey(e)) === picked.key)
  }, [expenses, picked, parents])
  const range = useMemo(() => periodRange(period, month, expenses), [period, month, expenses])
  const inside = useMemo(() => inRange(filtered, range), [filtered, range])
  const bars = useMemo(() => buckets(filtered, range), [filtered, range])
  const line = useMemo(() => runningTotals(filtered, range), [filtered, range])
  const rows = useMemo(() => groupRows(inside, group === 'account' ? paidWithKey : (e) => topLevelId(e.categoryId, parents)), [inside, group, parents])
  const spent = inside.reduce((s, e) => s + e.amount, 0)
  const avg = average(bars)
  const diff = line.now - line.beforeAtSamePoint
  const unitWord = { day: 'day', week: 'week', month: 'month', year: 'year' }[range.unit]

  const nameOf = (by: GroupBy, key: string) => {
    if (by === 'category') return categoryMap.get(key)?.name ?? 'Other'
    if (key.startsWith('a:')) return accountMap.get(key.slice(2))?.label ?? 'Account'
    return PAYMENT_METHOD_LABELS[key.slice(2) as PaymentMethod] ?? 'Other'
  }
  const disc = (by: GroupBy, key: string) =>
    by === 'category' ? <KindDisc category={categoryMap.get(key)} byId={categoryMap} /> : <PayDisc Icon={key.startsWith('a:') ? Landmark : (PAY_ICON[key.slice(2) as PaymentMethod] ?? Wallet)} />
  const title = picked ? nameOf(picked.by, picked.key) : 'All spending'
  const listCount = group === 'transaction' ? inside.length : rows.length

  return (
    <View style={{ gap: 28 }}>
      <ACard gap={12}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Txt size={14} color={V2.muted} numberOfLines={1}>{title}</Txt>
            <Txt weight="semibold" size={34} numberOfLines={1} adjustsFontSizeToFit style={{ letterSpacing: -1.5, fontVariant: ['tabular-nums'] }}>{formatCurrency(spent)}</Txt>
          </View>
          <View accessibilityRole="tablist" accessibilityLabel="Chart" style={{ flexDirection: 'row', gap: 2, padding: 4, borderRadius: 26, backgroundColor: V2.chip }}>
            {([
              ['line', ChartSpline, 'Line chart'],
              ['bar', ChartColumn, 'Bar chart'],
              ['ring', ChartPie, 'Ring chart'],
            ] as const).map(([m, Icon, label]) => (
              <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: mode === m }} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? V2.green : V2.card }}>
                <Icon size={19} color={mode === m ? V2.onGreen : V2.muted} strokeWidth={1.8} />
              </Pressable>
            ))}
          </View>
        </View>
        {mode === 'bar' && <Txt weight="medium" size={14}>{formatCurrency(Math.round(avg))} average a {unitWord}</Txt>}
        {mode === 'line' && period !== 'MAX' && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            {diff > 0 ? <ArrowUpRight size={14} color={ink('#9A5018')} /> : <ArrowDownRight size={14} color={V2.greenInk} />}
            <Txt weight="medium" size={14} color={diff > 0 ? ink('#9A5018') : V2.greenInk} style={{ flexShrink: 1 }}>
              {formatCurrency(Math.abs(Math.round(diff)))} {diff > 0 ? 'more' : 'less'} than {BEFORE_LABEL[period]}
            </Txt>
          </View>
        )}
        {mode === 'ring' && <Txt weight="medium" size={14}>{range.label}</Txt>}

        <View>
          {mode === 'bar' && <Bars bars={bars} />}
          {mode === 'line' && <LineChart data={line} compare={period !== 'MAX'} />}
          {mode === 'ring' && <RingChart rows={rows} spent={spent} />}
        </View>

        <Seg label="Time range" track="mint" value={period} onChange={setPeriod} options={PERIODS.map((p) => [p, PERIOD_LABEL[p]] as const)} />
      </ACard>

      {picked ? (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 22, backgroundColor: V2.card, boxShadow: V2.shadow }}>
            {disc(picked.by, picked.key)}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt weight="semibold" size={16} numberOfLines={1}>{title}</Txt>
              <Txt size={13} color={V2.muted}>{inside.length} transaction{inside.length === 1 ? '' : 's'}</Txt>
            </View>
            <Pressable onPress={() => setPicked(null)} accessibilityRole="button" style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: V2.chip }}>
              <Txt weight="semibold" size={14}>Clear</Txt>
            </Pressable>
          </View>
          {byDay(inside).map((d) => (
            <View key={d.date}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, marginBottom: 2 }}>
                <Txt weight="semibold" size={15}>{d.label}</Txt>
                <Txt size={14} color={V2.muted} style={{ fontVariant: ['tabular-nums'] }}>−{formatCurrency(d.total)}</Txt>
              </View>
              {d.items.map((e) => (
                <TxnRow key={e.id} e={e} categoryMap={categoryMap} sub={e.notes || (e.accountId ? accountMap.get(e.accountId)?.label : PAYMENT_METHOD_LABELS[e.paymentMethod]) || ''} onPress={() => onSelect(e)} />
              ))}
            </View>
          ))}
          {inside.length === 0 && <Txt size={14} color={V2.muted} style={{ textAlign: 'center', paddingVertical: 24 }}>Nothing spent here in this time.</Txt>}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Seg
            label="Group by"
            value={group}
            onChange={(g) => {
              setGroup(g)
              setShowAll(false)
            }}
            options={[
              ['category', 'Category'],
              ['account', 'Paid with'],
              ['transaction', 'Transaction'],
            ]}
          />
          <View>
            {group === 'transaction'
              ? [...inside]
                  .sort((a, b) => b.amount - a.amount)
                  .slice(0, showAll ? undefined : 5)
                  .map((e) => (
                    <TxnRow key={e.id} e={e} categoryMap={categoryMap} sub={`${byDay([e])[0].label.replace(/ \d{4}$/, '')}${e.notes ? `, ${e.notes}` : ''}`} pct={spent ? Math.round((e.amount / spent) * 100) : 0} onPress={() => onSelect(e)} />
                  ))
              : rows.slice(0, showAll ? undefined : 5).map((r) => (
                  <ListRow
                    key={r.key}
                    icon={disc(group, r.key)}
                    name={nameOf(group, r.key)}
                    sub={`${r.count} transaction${r.count === 1 ? '' : 's'}`}
                    amount={`−${formatCurrency(r.amount)}`}
                    amountSub={`${r.pct}%`}
                    onPress={() => {
                      setPicked({ by: group, key: r.key })
                      setShowAll(false)
                    }}
                  />
                ))}
            {inside.length === 0 && <Txt size={14} color={V2.muted} style={{ textAlign: 'center', paddingVertical: 24 }}>Nothing spent in this time.</Txt>}
          </View>
          {listCount > 5 && (
            <Pressable onPress={() => setShowAll((v) => !v)} accessibilityRole="button" style={({ pressed }) => ({ height: 56, borderRadius: 28, backgroundColor: V2.card, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <Txt weight="semibold" size={17}>{showAll ? 'See less' : 'See all'}</Txt>
            </Pressable>
          )}
        </View>
      )}
    </View>
  )
}

function TxnRow({ e, categoryMap, sub, pct, onPress }: { e: Expense; categoryMap: Map<string, Category>; sub: string; pct?: number; onPress: () => void }) {
  const c = categoryMap.get(e.categoryId)
  return <ListRow icon={<KindDisc category={c} byId={categoryMap} />} name={c ? categoryPath(c, categoryMap) : 'Other'} sub={sub} amount={`−${formatCurrency(e.amount)}`} amountSub={pct != null ? `${pct}%` : undefined} onPress={onPress} />
}

/** Grows from 0 to 1 once when the chart appears, or whenever `key` changes. */
function useGrow(key: string) {
  const [k, setK] = useState(0)
  const [seen, setSeen] = useState(key)
  if (seen !== key) {
    setSeen(key)
    setK(0)
  }
  useEffect(() => {
    if (k >= 1) return
    const id = requestAnimationFrame(() => setK((v) => Math.min(1, v + 0.08)))
    return () => cancelAnimationFrame(id)
  }, [k])
  return 1 - Math.pow(1 - k, 3)
}

/** Bars as on the Explore board: the largest (or the tapped one) green with its amount above. */
function Bars({ bars }: { bars: ReturnType<typeof buckets> }) {
  const grow = useGrow(bars.map((b) => b.total).join())
  const max = Math.max(...bars.map((b) => b.total), 1)
  const top = bars.reduce((k, b, i) => (b.total > bars[k].total ? i : k), 0)
  const [tapped, setTapped] = useState<number | null>(null)
  const sel = tapped !== null && tapped < bars.length ? tapped : top
  const every = Math.ceil(bars.length / 7)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 200 }}>
      {bars.map((b, i) => {
        const on = i === sel && b.total > 0
        return (
          <Pressable key={i} onPress={() => setTapped(i)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${b.label}: ${formatCurrency(b.total)}`} style={{ flex: 1, height: 200, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
            <Txt weight="semibold" size={12} numberOfLines={1} style={{ opacity: on ? 1 : 0 }}>{formatCurrencyCompact(b.total).replace(/\.\d+/, '')}</Txt>
            <View style={{ width: '70%', maxWidth: 30, height: Math.max(6, Math.round((b.total / max) * 150 * grow)), borderRadius: 10, overflow: 'hidden', backgroundColor: on ? V2.green : b.future ? fill('#EEF2EF') : fill('#DCE8E1') }}>
              {on ? <GreenFill radius={10} /> : !b.future && <View style={{ position: 'absolute', inset: 0, backgroundColor: fill('#CBDED3') } as never} />}
            </View>
            <Txt weight={on ? 'semibold' : 'regular'} size={12} color={on ? V2.ink : V2.muted} numberOfLines={1} style={{ opacity: i % every === 0 || on ? 1 : 0 }}>{b.label}</Txt>
          </Pressable>
        )
      })}
    </View>
  )
}

function LineChart({ data, compare }: { data: ReturnType<typeof runningTotals>; compare: boolean }) {
  const n = data.current.length
  const max = Math.max(...data.previous.map((v) => (compare ? v : 0)), ...data.current.map((v) => v ?? 0), 1)
  const top = 12
  const base = H - 24
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * W)
  const y = (v: number) => base - (v / max) * (base - top)
  const path = (vals: (number | null)[]) => vals.reduce<string>((d, v, i) => (v === null ? d : d + `${d ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`), '')
  const lastI = data.current.reduce<number>((k, v, i) => (v !== null ? i : k), 0)
  const lastV = data.current[lastI] ?? 0
  return (
    <Svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ aspectRatio: W / H }}>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <SvgLine key={f} x1={0} x2={W} y1={base - f * (base - top)} y2={base - f * (base - top)} stroke={fill('#EDF0EC')} strokeWidth={1} />
      ))}
      {compare && <Path d={path(data.previous)} fill="none" stroke={ringOther()} strokeWidth={1.5} />}
      <Path d={path(data.current)} fill="none" stroke={V2.green} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
      <SvgLine x1={0} x2={W} y1={y(lastV)} y2={y(lastV)} stroke={ringOther()} strokeDasharray="3 4" />
      <Circle cx={x(lastI)} cy={y(lastV)} r={5} fill={fill('#ffffff')} stroke={V2.green} strokeWidth={2.4} />
      <SvgText fontFamily={FONT.regular} x={2} y={H - 6} fontSize={11} fill={V2.muted}>{data.startLabel}</SvgText>
      <SvgText fontFamily={FONT.regular} x={W - 2} y={H - 6} fontSize={11} textAnchor="end" fill={V2.muted}>{data.endLabel}</SvgText>
    </Svg>
  )
}

/** The groups as a ring with even gaps (five largest, then the rest), the total in the middle. */
function RingChart({ rows, spent }: { rows: ReturnType<typeof groupRows>; spent: number }) {
  const parts = rows.slice(0, 5).map((r, i) => ({ amount: r.amount, color: ringColor(i) }))
  const rest = rows.slice(5).reduce((s, r) => s + r.amount, 0)
  if (rest > 0) parts.push({ amount: rest, color: ringOther() })
  return (
    <View style={{ alignSelf: 'center', width: 210, height: 210 }}>
      <Ring parts={parts} total={spent} size={210} />
      <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' } as never}>
        <Txt weight="semibold" size={24} style={{ letterSpacing: -1, fontVariant: ['tabular-nums'] }}>{formatCurrencyCompact(spent)}</Txt>
        <Txt size={13} color={V2.muted}>Total spent</Txt>
      </View>
    </View>
  )
}
