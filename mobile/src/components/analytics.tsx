/**
 * Analytics on the phone, as on the V2 boards (canvas: New: Analytics, charts): the shared pieces and the
 * Overview and Categories pages. The web app has the same in src/components/insights.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { Pressable, View, type ViewStyle } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Svg, { Circle, Path } from 'react-native-svg'
import { endOfMonth, format, isSameDay, isSameMonth, min as earliest, parseISO, subDays, subMonths } from 'date-fns'
import { Banknote, Check, CreditCard, Landmark, Smartphone, Sprout, TriangleAlert, Wallet, X, type LucideIcon } from 'lucide-react-native'
import { regretExpenses } from '@shared/lib/analytics'
import { formatCurrency } from '@shared/lib/currency'
import { KIND_COLOR, categoryKind, type KindSource } from '@shared/lib/kinds'
import { VERSES } from '@shared/lib/scripture'
import { PAYMENT_METHOD_LABELS, type Category, type Expense, type PaymentMethod } from '@shared/types'
import { Txt } from '@/components/ui'
import { CatIcon, GreenFill, V2 } from '@/components/addkit'

export const TYPE_COLOR = { need: '#5F7CC6', want: '#CF8B4E', savings: '#317352', giving: '#8274CC' } as const
export const RING_COLORS = ['#5F7CC6', '#317352', '#8274CC', '#B8647A', '#D9A850']
export const RING_OTHER = '#C5D1CA'
const PALE_BAR = ['#BAD3C5', '#DCE8E1'] as const
export const PAY_ICON: Record<PaymentMethod, LucideIcon> = { upi: Smartphone, credit_card: CreditCard, debit_card: CreditCard, cash: Banknote, bank_transfer: Landmark, wallet: Wallet }

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)
const num = { fontVariant: ['tabular-nums' as const] }

/* ------------------------------------------------------------------ pieces */

export function ACard({ children, gap = 16, style }: { children: ReactNode; gap?: number; style?: ViewStyle }) {
  return <View style={[{ backgroundColor: V2.white, borderRadius: 22, padding: 18, gap, boxShadow: V2.shadow }, style]}>{children}</View>
}

export function H2({ children }: { children: ReactNode }) {
  return (
    <Txt weight="semibold" size={19} style={{ letterSpacing: -0.3, lineHeight: 24 }} accessibilityRole="header">
      {children}
    </Txt>
  )
}

/** A pill switch: the chosen option green, on a white (or pale green) track. */
export function Seg<T extends string>({ value, options, onChange, label, track = 'white', tall = false, fit = false }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string; track?: 'white' | 'mint'; tall?: boolean; fit?: boolean }) {
  const h = tall ? 44 : 40
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 2, padding: 4, borderRadius: h / 2 + 4, backgroundColor: track === 'white' ? V2.white : V2.chip }}>
      {options.map(([v, text]) => {
        const on = v === value
        return (
          <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ ...(fit ? { paddingHorizontal: 12 } : { flexGrow: 1, flexBasis: 0, paddingHorizontal: 10 }), height: h, borderRadius: h / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {on && <GreenFill radius={h / 2} />}
            <Txt weight={on ? 'semibold' : 'medium'} size={14} color={on ? V2.white : V2.muted} numberOfLines={1}>
              {text}
            </Txt>
          </Pressable>
        )
      })}
    </View>
  )
}

/** A bar cut into rounded pieces, one per part, with even gaps. A colour of 'gradient' is the green gradient. */
export function PieceBar({ parts, height, radius, label }: { parts: { value: number; color: string }[]; height: number; radius: number; label: string }) {
  const shown = parts.filter((p) => p.value > 0)
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 4, height }}>
      {shown.map((p, i) => (
        <View key={i} style={{ flexGrow: p.value, flexBasis: 0, minWidth: 4, borderRadius: radius, overflow: 'hidden', backgroundColor: p.color === 'gradient' ? V2.green : p.color }}>
          {p.color === 'gradient' && <GreenFill radius={radius} />}
        </View>
      ))}
      {shown.length === 0 && <View style={{ flex: 1, borderRadius: radius, backgroundColor: '#DDE7E1' }} />}
    </View>
  )
}

/** A thin bar: the share in green, the rest pale, with a small gap between. */
export function ShareBar({ value, label, color = V2.green }: { value: number; label: string; color?: string }) {
  const p = Math.max(0, Math.min(100, value))
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 3, height: 8, marginVertical: 5 }}>
      {p > 0 && <View style={{ width: `${p}%`, minWidth: 8, borderRadius: 4, backgroundColor: color }} />}
      {p < 100 && <View style={{ flex: 1, borderRadius: 4, backgroundColor: '#DDE7E1' }} />}
    </View>
  )
}

export function LegendRow({ color, name, share, amount }: { color: string; name: string; share?: string; amount: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 }}>
      <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: color }} />
      <Txt weight="medium" size={15} numberOfLines={1} style={{ flex: 1 }}>{name}</Txt>
      {share !== undefined && <Txt size={14} color={V2.muted} style={[{ width: 44, textAlign: 'right' }, num]}>{share}</Txt>}
      <Txt weight="semibold" size={15} style={[{ minWidth: 76, textAlign: 'right' }, num]}>{amount}</Txt>
    </View>
  )
}

/** A category's icon on a disc in its kind's colours. */
export function KindDisc({ category, byId, size = 42 }: { category?: Category; byId: Map<string, KindSource>; size?: number }) {
  const k = KIND_COLOR[categoryKind(category, byId)]
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: k.tint, alignItems: 'center', justifyContent: 'center' }}>
      <CatIcon category={category} size={19} color={k.ink} />
    </View>
  )
}

export function PayDisc({ Icon }: { Icon: LucideIcon }) {
  return (
    <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: V2.chip, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={19} color={V2.green} strokeWidth={1.8} />
    </View>
  )
}

/** A list row: a disc, a name with a line under it, and the amount (with a line under it). */
export function ListRow({ icon, name, sub, amount, amountSub, onPress }: { icon: ReactNode; name: string; sub?: string; amount: string; amountSub?: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`${name}, ${amount}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, opacity: pressed ? 0.75 : 1 })}>
      {icon}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Txt weight="medium" size={15} numberOfLines={1}>{name}</Txt>
        {!!sub && <Txt size={13} color={V2.muted} numberOfLines={1}>{sub}</Txt>}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 1 }}>
        <Txt weight="semibold" size={15} style={num}>{amount}</Txt>
        {!!amountSub && <Txt size={13} color={V2.muted}>{amountSub}</Txt>}
      </View>
    </Pressable>
  )
}

/** A ring of parts with even gaps, as on the Categories board. */
export function Ring({ parts, total, size = 250 }: { parts: { amount: number; color: string }[]; total: number; size?: number }) {
  const shown = parts.filter((p) => p.amount > 0)
  const c = size / 2
  const r = size * 0.444
  const w = size * 0.104
  const gapDeg = shown.length > 1 ? 2.6 : 0
  const pt = (deg: number) => [c + r * Math.sin((deg * Math.PI) / 180), c - r * Math.cos((deg * Math.PI) / 180)]
  let at = 0
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {(total <= 0 || shown.length === 0) && <Circle cx={c} cy={c} r={r} fill="none" stroke="#DDE7E1" strokeWidth={w} />}
      {total > 0 && shown.length === 1 && <Circle cx={c} cy={c} r={r} fill="none" stroke={shown[0].color} strokeWidth={w} />}
      {total > 0 &&
        shown.length > 1 &&
        shown.map((p, i) => {
          const sweep = (p.amount / total) * 360
          const from = at + gapDeg / 2
          const to = at + sweep - gapDeg / 2
          at += sweep
          if (to <= from) return null
          const [x1, y1] = pt(from)
          const [x2, y2] = pt(to)
          return <Path key={i} d={`M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`} stroke={p.color} strokeWidth={w} fill="none" />
        })}
    </Svg>
  )
}

/* ---------------------------------------------------------------- Overview */

export interface TypeSplit {
  needs: number
  wants: number
  savings: number
  giving: number
  needsPct: number
  wantsPct: number
  savingsPct: number
  givingPct: number
}

export function OverviewPage({ month, own, months, spent, income, breakdown, topCats, byId }: {
  month: Date
  own: Expense[]
  months: { label: string; income: number; spent: number }[]
  spent: number
  income: number
  breakdown: TypeSplit
  topCats: { categoryId: string; amount: number }[]
  byId: Map<string, Category>
}) {
  return (
    <View style={{ gap: 28 }}>
      <KeptCard spent={spent} income={income} />
      <SpendingCard month={month} own={own} />
      <IncomeAndSpending months={months} />
      <WhereItWent b={breakdown} />
      <ACard>
        <H2>Top categories</H2>
        {topCats.length === 0 && <Txt size={14} color={V2.muted}>Nothing spent this month yet.</Txt>}
        {topCats.slice(0, 5).map((x) => {
          const c = byId.get(x.categoryId)
          const p = pct(x.amount, spent)
          return (
            <View key={x.categoryId} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ width: 22, alignItems: 'center' }}>
                <CatIcon category={c} size={20} color={V2.ink} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                  <Txt weight="semibold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{c?.name ?? 'Other'}</Txt>
                  <Txt weight="semibold" size={15} style={num}>{formatCurrency(x.amount)}</Txt>
                </View>
                <ShareBar value={p} label={`${c?.name ?? 'Other'} ${p} percent`} />
              </View>
            </View>
          )
        })}
      </ACard>
    </View>
  )
}

function KeptCard({ spent, income }: { spent: number; income: number }) {
  const kept = income - spent
  const keptPct = income > 0 ? Math.round((kept / income) * 100) : null
  const spentShare = income > 0 ? Math.min(100, Math.round((spent / income) * 100)) : spent > 0 ? 100 : 0
  return (
    <View style={{ borderRadius: 28, overflow: 'hidden', paddingHorizontal: 20, paddingVertical: 22, gap: 10 }}>
      <LinearGradient colors={['#2D6B4D', '#1F4837']} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ position: 'absolute', inset: 0 } as ViewStyle} />
      <LinearGradient colors={['rgba(120,200,156,0.38)', 'rgba(120,200,156,0)']} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.8 }} style={{ position: 'absolute', inset: 0 } as ViewStyle} />
      <Txt size={15} color="#C4DCD0">{kept < 0 ? 'Spent more than you earned' : 'Kept from income'}</Txt>
      <Txt weight="semibold" size={56} color={V2.white} style={[{ letterSpacing: -2.5, lineHeight: 60 }, num]}>{keptPct === null ? '—' : `${keptPct}%`}</Txt>
      <View accessible accessibilityRole="image" accessibilityLabel={`${spentShare} percent spent, ${Math.max(0, 100 - spentShare)} percent kept`} style={{ flexDirection: 'row', gap: 4, height: 44 }}>
        {spentShare > 0 && <View style={{ flexGrow: spentShare, flexBasis: 0, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)' }} />}
        {spentShare < 100 && <View style={{ flexGrow: 100 - spentShare, flexBasis: 0, borderRadius: 14, backgroundColor: V2.white }} />}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <Txt weight="medium" size={15} color={V2.white}>{formatCurrency(spent)} spent</Txt>
        <Txt weight="semibold" size={15} color={V2.white}>{kept < 0 ? `${formatCurrency(-kept)} over` : `${formatCurrency(kept)} kept`}</Txt>
      </View>
    </View>
  )
}

function SpendingCard({ month, own }: { month: Date; own: Expense[] }) {
  const [span, setSpan] = useState<'7d' | '6m'>('7d')
  const [picked, setPicked] = useState<number | null>(null)
  const bars = useMemo(() => {
    if (span === '7d') {
      const last = earliest([endOfMonth(month), new Date()])
      return Array.from({ length: 7 }, (_, k) => {
        const d = subDays(last, 6 - k)
        const list = own.filter((e) => isSameDay(parseISO(e.date), d))
        return { short: format(d, 'EEE'), long: format(d, 'EEEE, d MMM'), value: list.reduce((s, e) => s + e.amount, 0), count: list.length }
      })
    }
    return Array.from({ length: 6 }, (_, k) => {
      const m = subMonths(month, 5 - k)
      const list = own.filter((e) => isSameMonth(parseISO(e.date), m))
      return { short: format(m, 'MMM'), long: format(m, 'MMMM yyyy'), value: list.reduce((s, e) => s + e.amount, 0), count: list.length }
    })
  }, [span, month, own])
  const sel = picked !== null && picked < bars.length ? picked : bars.length - 1
  const max = Math.max(...bars.map((b) => b.value), 1)
  const total = bars.reduce((s, b) => s + b.value, 0)
  const x = bars[sel]
  return (
    <ACard gap={14}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <H2>Spending</H2>
        <Seg
          label="Spending over"
          track="mint"
          tall
          fit
          value={span}
          onChange={(v) => {
            setSpan(v)
            setPicked(null)
          }}
          options={[
            ['7d', '7 days'],
            ['6m', '6 months'],
          ]}
        />
      </View>
      <Txt weight="semibold" size={30} style={[{ letterSpacing: -1.3 }, num]}>{formatCurrency(total)}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 170 }}>
        {bars.map((b, k) => {
          const on = k === sel
          return (
            <Pressable key={b.long} onPress={() => setPicked(k)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${b.long}, ${formatCurrency(b.value)}`} style={{ flex: 1, height: 170, alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
              <Txt weight="semibold" size={12} style={{ opacity: on ? 1 : 0, width: 76, flexShrink: 0, textAlign: 'center' }}>{formatCurrency(b.value)}</Txt>
              <View style={{ width: 30, maxWidth: '80%', height: Math.max(6, Math.round((b.value / max) * 120)), borderRadius: 10, overflow: 'hidden', backgroundColor: on ? V2.green : PALE_BAR[1] }}>
                {!on && <LinearGradient colors={PALE_BAR} style={{ position: 'absolute', inset: 0 } as ViewStyle} />}
              </View>
              <Txt weight={on ? 'semibold' : 'regular'} size={12} color={on ? V2.ink : V2.muted}>{b.short}</Txt>
            </Pressable>
          )
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 12, rowGap: 2, paddingTop: 12, borderTopWidth: 1, borderColor: '#EDF0EC' }}>
        <Txt weight="semibold" size={15}>{x.long}</Txt>
        <Txt size={14} color={V2.muted}>{x.count === 0 ? 'No spending' : `${formatCurrency(x.value)} on ${x.count} ${x.count === 1 ? 'expense' : 'expenses'}`}</Txt>
      </View>
    </ACard>
  )
}

function IncomeAndSpending({ months }: { months: { label: string; income: number; spent: number }[] }) {
  const max = Math.max(...months.flatMap((m) => [m.income, m.spent]), 1)
  const now = months[months.length - 1]
  return (
    <ACard>
      <H2>Income and spending</H2>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {([
          ['Income', V2.green, now.income],
          ['Spent', '#CF9A4A', now.spent],
        ] as const).map(([label, color, value]) => (
          <View key={label} style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: color }} />
              <Txt size={14} color={V2.muted}>{label}</Txt>
            </View>
            <Txt weight="semibold" size={20} style={[{ letterSpacing: -0.3 }, num]}>{formatCurrency(value)}</Txt>
          </View>
        ))}
      </View>
      <View accessible accessibilityRole="image" accessibilityLabel={months.map((m) => `${m.label}: income ${formatCurrency(m.income)}, spent ${formatCurrency(m.spent)}`).join('; ')} style={{ flexDirection: 'row', alignItems: 'flex-end', minHeight: 170 }}>
        {months.map((m, i) => {
          const last = i === months.length - 1
          return (
            <View key={m.label + i} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 4, alignItems: 'flex-end' }}>
                <View style={{ width: 15, borderRadius: 7, height: Math.max(4, Math.round((m.income / max) * 120)), backgroundColor: last ? V2.green : '#BFD8CB' }} />
                <View style={{ width: 15, borderRadius: 7, height: Math.max(4, Math.round((m.spent / max) * 120)), backgroundColor: last ? '#CF9A4A' : '#EBD9B4' }} />
              </View>
              <Txt weight={last ? 'semibold' : 'regular'} size={12} color={last ? V2.ink : V2.muted}>{m.label}</Txt>
            </View>
          )
        })}
      </View>
    </ACard>
  )
}

function WhereItWent({ b }: { b: TypeSplit }) {
  const rows = [
    ['Needs', b.needs, b.needsPct, TYPE_COLOR.need],
    ['Wants', b.wants, b.wantsPct, TYPE_COLOR.want],
    ['Savings', b.savings, b.savingsPct, TYPE_COLOR.savings],
    ['Giving', b.giving, b.givingPct, TYPE_COLOR.giving],
  ] as const
  return (
    <View style={{ gap: 14 }}>
      <H2>Where it went</H2>
      <PieceBar height={28} radius={10} label={`Needs ${b.needsPct}, wants ${b.wantsPct}, savings ${b.savingsPct}, giving ${b.givingPct} percent`} parts={rows.map(([, value, , color]) => ({ value, color }))} />
      <View style={{ gap: 4 }}>
        {rows.map(([label, amount, p, color]) => (
          <LegendRow key={label} color={color} name={label} share={`${p}%`} amount={formatCurrency(amount)} />
        ))}
      </View>
    </View>
  )
}

/* -------------------------------------------------------------- Categories */

export function CategoriesPage({ list, spent, topCats, byId, overall, pay, breakdown, onSelect }: {
  list: Expense[]
  spent: number
  topCats: { categoryId: string; amount: number }[]
  byId: Map<string, Category>
  overall: { status: string; pct: number; spent: number; limit: number } | null
  pay: { method: PaymentMethod; amount: number }[]
  breakdown: TypeSplit
  onSelect: (e: Expense) => void
}) {
  if (list.length === 0) return <Txt size={15} color={V2.muted} style={{ textAlign: 'center', paddingVertical: 40 }}>No expenses this month yet.</Txt>
  const legend = topCats.slice(0, 5).map((x, i) => ({ name: byId.get(x.categoryId)?.name ?? 'Other', amount: x.amount, color: RING_COLORS[i] }))
  const rest = topCats.slice(5).reduce((s, x) => s + x.amount, 0)
  if (rest > 0) legend.push({ name: 'Others', amount: rest, color: RING_OTHER })
  const payTotal = pay.reduce((s, p) => s + p.amount, 0)
  const regrets = regretExpenses(list)
  return (
    <View style={{ gap: 28 }}>
      <View style={{ gap: 22 }}>
        <View style={{ alignSelf: 'center', width: 250, height: 250 }} accessible accessibilityLabel={`Spending by category, total ${formatCurrency(spent)}`}>
          <Ring parts={legend} total={spent} />
          <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', gap: 4 } as ViewStyle}>
            <Txt weight="semibold" size={32} style={[{ letterSpacing: -1.4 }, num]}>{formatCurrency(spent)}</Txt>
            <Txt size={14} color={V2.muted}>Total spent</Txt>
          </View>
        </View>
        <View style={{ gap: 4 }}>
          {legend.map((l) => (
            <LegendRow key={l.name} color={l.color} name={l.name} share={`${pct(l.amount, spent)}%`} amount={formatCurrency(l.amount)} />
          ))}
        </View>
      </View>

      {overall && (
        <ACard gap={14}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: overall.status === 'over' ? '#F8EADB' : V2.chip }}>
              {overall.status === 'over' ? <TriangleAlert size={19} color="#9A5018" /> : <Sprout size={19} color={V2.green} />}
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Txt weight="semibold" size={16}>{overall.status === 'over' ? `You are ${Math.abs(100 - overall.pct)}% over your plan` : `You are ${Math.max(0, 100 - overall.pct)}% under your plan`}</Txt>
              <Txt size={14} color={V2.muted}>{formatCurrency(overall.spent)} of {formatCurrency(overall.limit)} this month</Txt>
            </View>
          </View>
        </ACard>
      )}

      {pay.length > 0 && (
        <ACard>
          <H2>Payment methods</H2>
          {pay.map((b) => {
            const Icon = PAY_ICON[b.method]
            const p = pct(b.amount, payTotal)
            return (
              <View key={b.method} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon size={18} color={V2.ink} strokeWidth={1.8} />
                    <Txt weight="semibold" size={15}>{PAYMENT_METHOD_LABELS[b.method]}</Txt>
                  </View>
                  <Txt weight="semibold" size={15} style={num}>{formatCurrency(b.amount)}</Txt>
                </View>
                <ShareBar value={p} label={`${PAYMENT_METHOD_LABELS[b.method]} ${p} percent`} />
              </View>
            )
          })}
        </ACard>
      )}

      {regrets.length > 0 && (
        <View style={{ gap: 8 }}>
          <View style={{ gap: 2 }}>
            <H2>Things you may regret</H2>
            <Txt size={14} color={V2.muted}>Large “want” purchases this month</Txt>
          </View>
          <View>
            {regrets.map((e) => {
              const c = byId.get(e.categoryId)
              return <ListRow key={e.id} icon={<KindDisc category={c} byId={byId} />} name={e.notes || c?.name || 'Purchase'} sub="Want" amount={formatCurrency(e.amount)} onPress={() => onSelect(e)} />
            })}
          </View>
        </View>
      )}

      <Necessary list={list} byId={byId} onSelect={onSelect} />

      <View style={{ gap: 14 }}>
        <H2>Monthly summary</H2>
        <PieceBar
          height={44}
          radius={14}
          label={`Giving ${breakdown.givingPct}, needs ${breakdown.needsPct}, wants ${breakdown.wantsPct}, savings ${breakdown.savingsPct} percent`}
          parts={[
            { value: breakdown.givingPct, color: TYPE_COLOR.giving },
            { value: breakdown.needsPct, color: TYPE_COLOR.need },
            { value: breakdown.wantsPct, color: TYPE_COLOR.want },
            { value: breakdown.savingsPct, color: 'gradient' },
          ]}
        />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {([
            ['Giving', breakdown.givingPct, TYPE_COLOR.giving],
            ['Needs', breakdown.needsPct, TYPE_COLOR.need],
            ['Wants', breakdown.wantsPct, TYPE_COLOR.want],
            ['Savings', breakdown.savingsPct, TYPE_COLOR.savings],
          ] as const).map(([label, p, color]) => (
            <View key={label} style={{ flex: 1 }}>
              <Txt weight="semibold" size={20} style={[{ letterSpacing: -0.3 }, num]}>{p}%</Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: color }} />
                <Txt size={13} color={V2.muted}>{label}</Txt>
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  )
}

export function Necessary({ list, byId, onSelect }: { list: Expense[]; byId: Map<string, Category>; onSelect: (e: Expense) => void }) {
  const sum = (xs: Expense[]) => xs.reduce((s, e) => s + e.amount, 0)
  const yesList = list.filter((e) => e.pleasesGod === true)
  const noList = list.filter((e) => e.pleasesGod === false)
  const yes = sum(yesList)
  const no = sum(noList)
  const answered = yes + no
  const reflect = [...noList].sort((a, b) => b.amount - a.amount).slice(0, 5)
  return (
    <View style={{ borderRadius: 22, overflow: 'hidden', padding: 18, gap: 12, backgroundColor: V2.white, boxShadow: V2.shadow }}>
      <LinearGradient colors={['#FFFFFF', '#D6EBDF']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ position: 'absolute', inset: 0 } as ViewStyle} />
      <H2>Necessary spending</H2>
      <Txt size={14} color={V2.muted} style={{ marginTop: -4 }}>What you said about each expense this month</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Txt weight="semibold" size={40} style={[{ letterSpacing: -1.8 }, num]}>{answered > 0 ? `${pct(yes, answered)}%` : '—'}</Txt>
        <Txt size={15} color={V2.muted}>was necessary</Txt>
      </View>
      <PieceBar height={28} radius={10} label={`${pct(yes, answered)} percent necessary`} parts={[{ value: yes, color: V2.green }, { value: no, color: V2.over }]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Check size={17} color={V2.ink} strokeWidth={2.4} />
          <Txt weight="medium" size={15}>Necessary</Txt>
        </View>
        <Txt weight="semibold" size={15} style={num}>{formatCurrency(yes)}</Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <X size={17} color={V2.over} strokeWidth={2.4} />
          <Txt weight="medium" size={15} color={V2.over}>Not necessary</Txt>
        </View>
        <Txt weight="semibold" size={15} style={num}>{formatCurrency(no)}</Txt>
      </View>
      {reflect.length > 0 && (
        <>
          <Txt weight="medium" size={14} color={V2.muted}>To reflect on</Txt>
          <View>
            {reflect.map((e) => (
              <Pressable key={e.id} onPress={() => onSelect(e)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, opacity: pressed ? 0.75 : 1 })}>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Txt weight="medium" size={15} numberOfLines={1}>{byId.get(e.categoryId)?.name ?? 'Expense'}</Txt>
                  <Txt size={13} color={V2.muted} numberOfLines={1}>{[format(parseISO(e.date), 'd MMM'), e.notes].filter(Boolean).join(', ')}</Txt>
                </View>
                <Txt weight="semibold" size={15} style={num}>{formatCurrency(e.amount)}</Txt>
              </Pressable>
            ))}
          </View>
        </>
      )}
      <Txt size={13} color={V2.muted} style={{ lineHeight: 18 }}>{`“${VERSES.glory.text}” ${VERSES.glory.ref}`}</Txt>
    </View>
  )
}


/* ------------------------------------------------------------------ section pieces */

export const PALE = '#C4DCD0'
/** Status colours for a bar: on track, close to the limit, over it. */
export const STATUS = { ok: { bar: V2.green, text: V2.muted }, warning: { bar: '#D09A3E', text: '#875711' }, over: { bar: '#B9432F', text: '#B9432F' } } as const

/** The dark green card at the top of a section (deep: the Income and Expenses one, with a soft light). */
export function DarkCard({ children, gap = 10, deep = false }: { children: ReactNode; gap?: number; deep?: boolean }) {
  return (
    <View style={{ borderRadius: 28, overflow: 'hidden', paddingHorizontal: 20, paddingVertical: 22, gap }}>
      {deep ? (
        <>
          <LinearGradient colors={['#3A7D5C', '#275542', '#1B3F30']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.75, y: 1 }} style={{ position: 'absolute', inset: 0 } as ViewStyle} />
          <LinearGradient colors={['rgba(170,225,195,0.30)', 'rgba(170,225,195,0)']} start={{ x: 1, y: 0 }} end={{ x: 0.45, y: 0.6 }} style={{ position: 'absolute', inset: 0 } as ViewStyle} />
        </>
      ) : (
        <>
          <LinearGradient colors={['#2D6B4D', '#1F4837']} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ position: 'absolute', inset: 0 } as ViewStyle} />
          <LinearGradient colors={['rgba(120,200,156,0.38)', 'rgba(120,200,156,0)']} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.8 }} style={{ position: 'absolute', inset: 0 } as ViewStyle} />
        </>
      )}
      {children}
    </View>
  )
}

/** The big white bar on a dark card: the share in white with its percent, the rest see-through. */
export function HeroBar({ value, label }: { value: number; label: string }) {
  const p = Math.max(0, Math.min(100, value))
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 4, height: 44, marginVertical: 2 }}>
      <View style={{ width: `${p}%`, minWidth: 44, borderRadius: 14, backgroundColor: V2.white, alignItems: 'flex-end', justifyContent: 'center' }}>
        <Txt weight="semibold" size={15} color="#275542" style={[{ paddingRight: 14 }, num]}>{Math.round(value)}%</Txt>
      </View>
      {p < 100 && <View style={{ flex: 1, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)' }} />}
    </View>
  )
}

/** A thin bar with an optional goal mark across it. */
export function GoalBar({ value, goal, label, height = 8 }: { value: number; goal?: number; label: string; height?: number }) {
  const p = Math.max(0, Math.min(100, value))
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 3, height, marginVertical: 5 }}>
      {p > 0 && <View style={{ width: `${p}%`, minWidth: height, borderRadius: height / 2, backgroundColor: V2.green }} />}
      {p < 100 && <View style={{ flex: 1, borderRadius: height / 2, backgroundColor: '#DDE7E1' }} />}
      {goal !== undefined && <View style={{ position: 'absolute', left: `${Math.min(100, goal)}%`, marginLeft: -1.5, top: -4, width: 3, height: 16, borderRadius: 2, backgroundColor: V2.green, borderWidth: 0, boxShadow: '0 0 0 2px #FFFFFF' }} />}
    </View>
  )
}

/** The main green button (or the pale or white one). */
export function Btn({ title, onPress, tone = 'green', size = 'md', icon, disabled, flex, label }: { title: string; onPress?: () => void; tone?: 'green' | 'pale' | 'white'; size?: 'md' | 'lg'; icon?: ReactNode; disabled?: boolean; flex?: boolean; label?: string }) {
  const h = size === 'lg' ? 50 : 44
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      style={({ pressed }) => ({ flex: flex ? 1 : undefined, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: h, paddingHorizontal: size === 'lg' ? 22 : 16, borderRadius: h / 2, overflow: 'hidden', backgroundColor: tone === 'green' ? V2.green : tone === 'pale' ? V2.chip : V2.white, opacity: disabled ? 0.6 : pressed ? 0.85 : 1, boxShadow: tone === 'green' ? '0 4px 12px rgba(39,85,66,0.20)' : undefined })}
    >
      {tone === 'green' && <GreenFill radius={h / 2} />}
      {icon ? <View>{icon}</View> : null}
      <Txt weight="semibold" size={size === 'lg' ? 16 : 14} color={tone === 'green' ? V2.white : V2.ink} style={{ letterSpacing: -0.2 }}>{title}</Txt>
    </Pressable>
  )
}

/** A heading with a line under it and an optional button on the right. */
export function Head({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <H2>{title}</H2>
        {!!sub && <Txt size={14} color={V2.muted}>{sub}</Txt>}
      </View>
      {action}
    </View>
  )
}

/** A dashed box of label and value lines (My plan, the loan summary, a savings plan's facts). */
export function FactBox({ rows }: { rows: [string, string][] }) {
  return (
    <View style={{ borderRadius: 22, borderWidth: 1, borderStyle: 'dashed', borderColor: V2.dashed, paddingHorizontal: 18, paddingVertical: 12 }}>
      {rows.map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 35 }}>
          <Txt size={15} color={V2.muted} style={{ flexShrink: 1 }}>{k}</Txt>
          <Txt weight="semibold" size={15} style={[{ textAlign: 'right', flexShrink: 1 }, num]}>{v}</Txt>
        </View>
      ))}
    </View>
  )
}

/** Big amount with a quiet "of …" beside it. */
export function BigAmount({ value, of, size = 52, color = V2.white, ofColor = PALE }: { value: string; of?: string; size?: number; color?: string; ofColor?: string }) {
  return (
    <Txt weight="semibold" size={size} color={color} style={[{ letterSpacing: -size * 0.045, lineHeight: size * 1.08 }, num]}>
      {value}
      {of ? <Txt size={Math.max(15, Math.round(size * 0.36))} color={ofColor} style={{ letterSpacing: -0.2 }}>{`  ${of.replace(/ /g, '\u00A0')}`}</Txt> : null}
    </Txt>
  )
}
