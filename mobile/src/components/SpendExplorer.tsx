import { useEffect, useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { Circle, G, Line as SvgLine, Path, Rect, Text as SvgText } from 'react-native-svg'
import { ArrowDownRight, ArrowUpRight, Banknote, ChartColumn, ChartPie, ChartSpline, CreditCard, Landmark, Smartphone, Wallet, type LucideIcon } from 'lucide-react-native'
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
import { Card, Txt } from '@/components/ui'
import { CategoryBadge } from '@/components/rows'
import { FONT, useTheme, type Theme } from '@/theme'

type Mode = 'line' | 'bar' | 'ring'
const W = 340
const H = 190
const PAY_ICON: Record<PaymentMethod, LucideIcon> = { upi: Smartphone, credit_card: CreditCard, debit_card: CreditCard, cash: Banknote, bank_transfer: Landmark, wallet: Wallet }

/**
 * One place to explore spending, the same as the web app's: a line, bars or a ring over a week, a month,
 * six months, a year or all time; then by category, by what paid for it, or one transaction at a time.
 */
export function SpendExplorer({ expenses, month, categories, onSelect }: { expenses: Expense[]; month: Date; categories: Category[]; onSelect: (e: Expense) => void }) {
  const t = useTheme()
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
  const badge = (by: GroupBy, key: string) => {
    if (by === 'category') return <CategoryBadge category={categoryMap.get(key)} size={44} />
    const Icon = key.startsWith('a:') ? Landmark : (PAY_ICON[key.slice(2) as PaymentMethod] ?? Wallet)
    return (
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={19} color={t.secondary} strokeWidth={1.7} />
      </View>
    )
  }
  const title = picked ? nameOf(picked.by, picked.key) : 'All spending'

  const pill = (on: boolean) => ({ height: 40, minWidth: 52, paddingHorizontal: 14, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: on ? t.surface : 'transparent' })

  return (
    <Card padded={false}>
      <View style={{ padding: 20, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt size={14} color={t.secondary} numberOfLines={1}>
              Spent · <Txt weight="medium" size={14}>{title}</Txt>
            </Txt>
            <Txt weight="semibold" size={34} style={{ letterSpacing: -1, marginTop: 2, fontVariant: ['tabular-nums'] }}>{formatCurrency(spent)}</Txt>
            {mode === 'bar' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                <ChartColumn size={13} color={t.chart[1]} />
                <Txt weight="medium" size={13} color={t.chart[1]}>{formatCurrency(Math.round(avg))} avg. per {unitWord}</Txt>
              </View>
            )}
            {mode === 'line' && period !== 'MAX' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 }}>
                {diff > 0 ? <ArrowUpRight size={13} color={t.want} /> : <ArrowDownRight size={13} color={t.positive} />}
                <Txt weight="medium" size={13} color={diff > 0 ? t.want : t.positive} style={{ flexShrink: 1 }}>
                  {formatCurrency(Math.abs(Math.round(diff)))} {diff > 0 ? 'more' : 'less'} than {BEFORE_LABEL[period]}
                </Txt>
              </View>
            )}
            <Txt size={13} color={t.tertiary}>{range.label}</Txt>
          </View>
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2, padding: 4, borderRadius: 999, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}>
            {([
              ['line', ChartSpline, 'Line'],
              ['bar', ChartColumn, 'Bars'],
              ['ring', ChartPie, 'Ring'],
            ] as const).map(([m, Icon, label]) => (
              <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: mode === m }} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? (t.scheme === 'dark' ? t.sheet : '#ffffff') : 'transparent' }}>
                <Icon size={17} color={mode === m ? t.text : t.tertiary} strokeWidth={1.8} />
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ marginTop: 16 }}>
          {mode === 'bar' && <Bars bars={bars} avg={avg} t={t} />}
          {mode === 'line' && <LineChart data={line} compare={period !== 'MAX'} t={t} />}
          {mode === 'ring' && <RingChart rows={rows} spent={spent} label={range.label} title={title} t={t} />}
        </View>

        <View accessibilityRole="tablist" style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
          {PERIODS.map((p) => (
            <Pressable key={p} onPress={() => setPeriod(p)} accessibilityRole="tab" accessibilityState={{ selected: period === p }} style={pill(period === p)}>
              <Txt weight={period === p ? 'semibold' : 'medium'} size={15} color={period === p ? t.text : t.tertiary}>{PERIOD_LABEL[p]}</Txt>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={{ borderTopWidth: 1, borderColor: t.border }}>
        {picked ? (
          <View style={{ padding: 20, paddingTop: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}>
              {badge(picked.by, picked.key)}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="semibold" size={16} numberOfLines={1}>{title}</Txt>
                <Txt size={13} color={t.tertiary}>{inside.length} transaction{inside.length === 1 ? '' : 's'}</Txt>
              </View>
              <Pressable onPress={() => setPicked(null)} accessibilityRole="button" style={{ height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center', backgroundColor: t.scheme === 'dark' ? t.sheet : '#ffffff', borderWidth: 1, borderColor: t.border }}>
                <Txt weight="medium" size={14}>Clear</Txt>
              </Pressable>
            </View>
            {byDay(inside).map((d) => (
              <View key={d.date} style={{ marginTop: 20 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Txt weight="semibold" size={16}>{d.label}</Txt>
                  <Txt size={14} color={t.tertiary} style={{ fontVariant: ['tabular-nums'] }}>−{formatCurrency(d.total)}</Txt>
                </View>
                {d.items.map((e) => (
                  <TxnRow key={e.id} e={e} categoryMap={categoryMap} sub={e.notes || (e.accountId ? accountMap.get(e.accountId)?.label : PAYMENT_METHOD_LABELS[e.paymentMethod]) || ''} onPress={() => onSelect(e)} />
                ))}
              </View>
            ))}
            {inside.length === 0 && <Txt size={14} color={t.tertiary} style={{ textAlign: 'center', paddingVertical: 24 }}>Nothing spent here in this time.</Txt>}
          </View>
        ) : (
          <>
            <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 16, paddingTop: 12 }}>
              {([
                ['category', 'Category'],
                ['account', 'Paid with'],
                ['transaction', 'Transaction'],
              ] as const).map(([g, label]) => (
                <Pressable
                  key={g}
                  onPress={() => {
                    setGroup(g)
                    setShowAll(false)
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: group === g }}
                  style={pill(group === g)}
                >
                  <Txt weight={group === g ? 'semibold' : 'medium'} size={15} color={group === g ? t.text : t.tertiary}>{label}</Txt>
                </Pressable>
              ))}
            </View>
            <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
              {group === 'transaction'
                ? [...inside]
                    .sort((a, b) => b.amount - a.amount)
                    .slice(0, showAll ? undefined : 5)
                    .map((e) => (
                      <TxnRow key={e.id} e={e} categoryMap={categoryMap} sub={`${byDay([e])[0].label.replace(/ \d{4}$/, '')}${e.notes ? ` · ${e.notes}` : ''}`} pct={spent ? Math.round((e.amount / spent) * 100) : 0} onPress={() => onSelect(e)} />
                    ))
                : rows.slice(0, showAll ? undefined : 5).map((r) => (
                    <Pressable
                      key={r.key}
                      onPress={() => {
                        setPicked({ by: group, key: r.key })
                        setShowAll(false)
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${nameOf(group, r.key)}, ${r.count} transactions, ${formatCurrency(r.amount)}`}
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}
                    >
                      {badge(group, r.key)}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt weight="medium" size={16} numberOfLines={1}>{nameOf(group, r.key)}</Txt>
                        <Txt size={13} color={t.tertiary}>{r.count} transaction{r.count === 1 ? '' : 's'}</Txt>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Txt weight="medium" size={16} style={{ fontVariant: ['tabular-nums'] }}>−{formatCurrency(r.amount)}</Txt>
                        <Txt size={13} color={t.tertiary}>{r.pct}%</Txt>
                      </View>
                    </Pressable>
                  ))}
              {inside.length === 0 && <Txt size={14} color={t.tertiary} style={{ textAlign: 'center', paddingVertical: 24 }}>Nothing spent in this time.</Txt>}
              {(group === 'transaction' ? inside.length : rows.length) > 5 && (
                <Pressable onPress={() => setShowAll((v) => !v)} accessibilityRole="button" style={{ height: 48, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt weight="medium" size={15}>{showAll ? 'See less' : 'See all'}</Txt>
                </Pressable>
              )}
            </View>
          </>
        )}
      </View>
    </Card>
  )
}

function TxnRow({ e, categoryMap, sub, pct, onPress }: { e: Expense; categoryMap: Map<string, Category>; sub: string; pct?: number; onPress: () => void }) {
  const t = useTheme()
  const c = categoryMap.get(e.categoryId)
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${c?.name ?? 'Other'}, spent ${formatCurrency(e.amount)}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}>
      <CategoryBadge category={c} size={44} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt weight="medium" size={16} numberOfLines={1}>{c ? categoryPath(c, categoryMap) : 'Other'}</Txt>
        <Txt size={13} color={t.tertiary} numberOfLines={1}>{sub}</Txt>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Txt weight="medium" size={16} style={{ fontVariant: ['tabular-nums'] }}>−{formatCurrency(e.amount)}</Txt>
        {pct != null && <Txt size={13} color={t.tertiary}>{pct}%</Txt>}
      </View>
    </Pressable>
  )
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

function Bars({ bars, avg, t }: { bars: ReturnType<typeof buckets>; avg: number; t: Theme }) {
  const grow = useGrow(bars.map((b) => b.total).join())
  const max = Math.max(avg, ...bars.map((b) => b.total), 1)
  const top = 14
  const base = H - 24
  const right = 44
  const slot = (W - right) / bars.length
  const bw = Math.min(26, slot * 0.56)
  const y = (v: number) => base - (v / max) * (base - top)
  const every = Math.ceil(bars.length / 8)
  return (
    <Svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ aspectRatio: W / H }}>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <SvgLine key={f} x1={0} x2={W - right} y1={base - f * (base - top)} y2={base - f * (base - top)} stroke={t.border} strokeWidth={1} />
      ))}
      <SvgLine x1={0} x2={W - right} y1={base} y2={base} stroke={t.border} strokeWidth={1.2} />
      {bars.map((b, i) => {
        const x = i * slot + (slot - bw) / 2
        const h = Math.max(b.total > 0 ? 3 : 0, (base - y(b.total)) * grow)
        return (
          <G key={i}>
            <Rect x={x} y={base - h} width={bw} height={h} rx={Math.min(6, bw / 2)} fill={b.future ? t.border : t.text} />
            {i % every === 0 && <SvgText fontFamily={FONT.regular} x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize={11} fill={t.tertiary}>{b.label}</SvgText>}
          </G>
        )
      })}
      {avg > 0 && (
        <G>
          <SvgLine x1={0} x2={W - right} y1={y(avg)} y2={y(avg)} stroke={t.chart[1]} strokeWidth={1.5} strokeDasharray="4 4" />
          <Rect x={W - right + 4} y={y(avg) - 10} width={right - 4} height={20} rx={6} fill={t.surface} />
          <SvgText x={W - right / 2 + 2} y={y(avg) + 4} textAnchor="middle" fontSize={11} fontFamily={FONT.semibold} fill={t.chart[1]}>{formatCurrencyCompact(avg).replace(/\.\d+/, '')}</SvgText>
        </G>
      )}
    </Svg>
  )
}

function LineChart({ data, compare, t }: { data: ReturnType<typeof runningTotals>; compare: boolean; t: Theme }) {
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
        <SvgLine key={f} x1={0} x2={W} y1={base - f * (base - top)} y2={base - f * (base - top)} stroke={t.border} strokeWidth={1} />
      ))}
      {compare && <Path d={path(data.previous)} fill="none" stroke={t.tertiary} strokeOpacity={0.55} strokeWidth={1.5} />}
      <Path d={path(data.current)} fill="none" stroke={t.text} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
      <SvgLine x1={0} x2={W} y1={y(lastV)} y2={y(lastV)} stroke={t.tertiary} strokeOpacity={0.5} strokeDasharray="3 4" />
      <Circle cx={x(lastI)} cy={y(lastV)} r={5} fill={t.scheme === 'dark' ? t.sheet : '#ffffff'} stroke={t.text} strokeWidth={2.2} />
      <SvgText fontFamily={FONT.regular} x={2} y={H - 6} fontSize={11} fill={t.tertiary}>{data.startLabel}</SvgText>
      <SvgText fontFamily={FONT.regular} x={W - 2} y={H - 6} fontSize={11} textAnchor="end" fill={t.tertiary}>{data.endLabel}</SvgText>
    </Svg>
  )
}

function RingChart({ rows, spent, label, title, t }: { rows: ReturnType<typeof groupRows>; spent: number; label: string; title: string; t: Theme }) {
  const colors = [t.chart[0], t.chart[1], t.chart[2], t.chart[3], t.scheme === 'dark' ? '#e8c470' : '#e2b45c']
  const parts = rows.slice(0, 5).map((r, i) => ({ amount: r.amount, color: colors[i] }))
  const rest = rows.slice(5).reduce((s, r) => s + r.amount, 0)
  if (rest > 0) parts.push({ amount: rest, color: t.chartOther })
  const grow = useGrow(parts.map((p) => p.amount).join())
  const size = 210
  const r = 92
  const c = 2 * Math.PI * r
  const gap = parts.length > 1 ? 6 : 0
  let at = 0
  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={t.surface} strokeWidth={10} />
        {spent > 0 &&
          parts.map((p, i) => {
            const len = (p.amount / spent) * c
            const dash = Math.max(len - gap, 1) * grow
            const el = (
              <Circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={10} strokeLinecap="round" strokeDasharray={`${dash} ${c - dash}`} strokeDashoffset={-at * grow} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
            )
            at += len
            return el
          })}
        <SvgText fontFamily={FONT.regular} x={size / 2} y={size / 2 - 22} textAnchor="middle" fontSize={13} fill={t.secondary}>{title.length > 20 ? `${title.slice(0, 19)}…` : title}</SvgText>
        <SvgText x={size / 2} y={size / 2 + 8} textAnchor="middle" fontSize={26} fontFamily={FONT.semibold} fill={t.text}>{formatCurrencyCompact(spent)}</SvgText>
        <SvgText fontFamily={FONT.regular} x={size / 2} y={size / 2 + 30} textAnchor="middle" fontSize={12} fill={t.tertiary}>{label}</SvgText>
      </Svg>
    </View>
  )
}
