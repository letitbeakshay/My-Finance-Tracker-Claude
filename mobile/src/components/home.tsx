import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Pressable, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import { format } from 'date-fns'
import { router } from 'expo-router'
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradient, Path, Stop, Text as SvgText } from 'react-native-svg'
import { ArrowDownLeft, ArrowDownRight, ArrowUpRight, Check, ChevronRight, HandHeart, Repeat, Target } from 'lucide-react-native'
import { expenseRepo } from '@shared/db/repository'
import { useBudgetItems, useEffectiveBudgets, useSavingsPlans } from '@shared/hooks/useLiveData'
import { budgetProgress } from '@shared/lib/budgets'
import { parentMap } from '@shared/lib/categoryTree'
import { formatCurrency, getCurrency } from '@shared/lib/currency'
import { frequentExpenses } from '@shared/lib/frequent'
import { itemsForMonth } from '@shared/lib/planMonth'
import { reimbursableIds } from '@shared/lib/reimbursement'
import { resolveIcon } from '@shared/lib/emojiIcons'
import type { MonthPlan } from '@shared/lib/stewardship'
import { changePct, type TrendPoint } from '@shared/lib/trend'
import type { Category, Expense } from '@shared/types'
import { Button, Card, HeroCard, Txt, useIsWide } from '@/components/ui'
import { Meter, statusColor } from '@/components/kit'
import { CategoryBadge } from '@/components/rows'
import { FONT, useTheme } from '@/theme'
import { openSection } from '@/components/section'

/* ------------------------------------------------------------------ Money */

/** A big amount with light decimals, like the web app's ₹55,494.75. */
export function Money({ value, size, color, weight = 'medium', decimals, style }: { value: number; size: number; color?: string; weight?: keyof typeof FONT; decimals?: boolean; style?: StyleProp<TextStyle> }) {
  const t = useTheme()
  const c = getCurrency()
  const show = decimals ?? !c.wholeUnits
  const abs = Math.abs(value)
  const rounded = show ? Math.round(abs * 100) / 100 : Math.round(abs)
  const whole = Math.trunc(rounded)
  const cents = show ? String(Math.round((rounded - whole) * 100)).padStart(2, '0') : ''
  return (
    <Txt weight={weight} size={size} color={color ?? t.text} numberOfLines={1} adjustsFontSizeToFit style={[{ letterSpacing: -size * 0.03, fontVariant: ['tabular-nums'] }, style]}>
      {value < 0 ? '−' : ''}
      {c.symbol}
      {whole.toLocaleString(c.locale)}
      {show && <Txt weight="regular" size={size} color={color ?? t.text} style={{ opacity: 0.55 }}>.{cents}</Txt>}
    </Txt>
  )
}

/** A bold section heading outside a card ("Categories", "Recent Transactions"). */
export function Heading({ children, action, size = 18 }: { children: ReactNode; action?: ReactNode; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, paddingHorizontal: 4 }}>
      <Txt weight="semibold" size={size}>{children}</Txt>
      {action}
    </View>
  )
}

/** "Manage ›" / "View all ›" link at the right of a heading. */
export function LinkAction({ label, onPress, muted }: { label: string; onPress: () => void; muted?: boolean }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      <Txt weight={muted ? 'medium' : 'semibold'} size={14} color={muted ? t.tertiary : t.accentInk}>{label}</Txt>
      {!muted && <ChevronRight size={16} color={t.accentInk} />}
    </Pressable>
  )
}

/* ------------------------------------------------------------------ Quick add */

/**
 * One tap adds the same expense again, today (as on the web): the last one you added and the ones you add most.
 * An "Undo" shows for a few seconds after.
 */
export function QuickRepeat({ expenses, categories, byId, onSaved, style }: { expenses: Expense[]; categories: Category[]; byId: Map<string, Category>; onSaved?: () => void; style?: StyleProp<ViewStyle> }) {
  const t = useTheme()
  const plans = useSavingsPlans()
  const [busy, setBusy] = useState<string | null>(null)
  const [done, setDone] = useState<{ id: string; text: string } | null>(null)
  const chips = useMemo(() => {
    const { last, top } = frequentExpenses(expenses, categories)
    return [...(last ? [{ ...last, isLast: true }] : []), ...top.map((f) => ({ ...f, isLast: false }))].slice(0, 6)
  }, [expenses, categories])
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDone(null), 5000)
    return () => clearTimeout(timer)
  }, [done])
  if (chips.length === 0) return null

  async function repeat(f: (typeof chips)[number]) {
    if (busy) return
    setBusy(f.key)
    try {
      const x = f.template
      const planStillThere = x.savingsPlanId && (plans ?? []).some((p) => p.id === x.savingsPlanId)
      const saved = await expenseRepo.add({
        amount: x.amount,
        categoryId: x.categoryId,
        type: x.type,
        paymentMethod: x.paymentMethod,
        accountId: x.accountId,
        notes: x.notes,
        date: format(new Date(), 'yyyy-MM-dd'),
        pleasesGod: x.pleasesGod,
        savingsPlanId: planStillThere ? x.savingsPlanId : undefined,
      })
      setDone({ id: saved.id, text: `Added ${formatCurrency(x.amount)} · ${f.label}` })
      onSaved?.()
    } catch {
      setDone({ id: '', text: 'Could not add it. Please try again.' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <View style={[{ marginBottom: 28 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
        <Repeat size={13} color={t.secondary} />
        <Txt weight="medium" size={13} color={t.secondary}>Quick add: tap to repeat</Txt>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {chips.map((f) => (
          <Pressable
            key={(f.isLast ? 'last:' : '') + f.key}
            onPress={() => repeat(f)}
            disabled={busy !== null}
            accessibilityRole="button"
            accessibilityLabel={`Add ${formatCurrency(f.amount)} ${f.label} again`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 14, height: 44, borderRadius: 22, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, opacity: busy === f.key ? 0.6 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] })}
          >
            <CategoryBadge category={byId.get(f.template.categoryId)} size={28} />
            <View style={{ maxWidth: 150 }}>
              <Txt weight="semibold" size={14} numberOfLines={1}>
                {f.isLast && <Txt weight="bold" size={11} color={t.accentInk}>LAST </Txt>}
                {f.label}
              </Txt>
              <Txt size={12} color={t.tertiary} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(f.amount)}</Txt>
            </View>
          </Pressable>
        ))}
      </View>
      {done && (
        <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingRight: 6, height: 44, borderRadius: 22, backgroundColor: t.primary }}>
          <Txt size={14} color={t.onPrimary} numberOfLines={1} style={{ flex: 1 }}>{done.text}</Txt>
          {done.id ? (
            <Pressable
              onPress={() => {
                expenseRepo.remove(done.id).catch(() => undefined)
                setDone(null)
              }}
              accessibilityRole="button"
              style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center' }}
            >
              <Txt weight="semibold" size={14} color={t.onPrimary}>Undo</Txt>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  )
}

/* ------------------------------------------------------------------ Trend hero */

/** The green panel: an Income / Expenses switch, the amount with light decimals, and six months as a line. */
export function TrendHero({ income, expenses, footer }: { income: TrendPoint[]; expenses: TrendPoint[]; footer?: ReactNode }) {
  const [mode, setMode] = useState<'income' | 'expenses'>('expenses')
  const [picked, setPicked] = useState<number | null>(null)
  const points = mode === 'income' ? income : expenses
  const active = Math.min(picked ?? points.length - 1, points.length - 1)
  const change = changePct(points, active)
  const up = (change ?? 0) >= 0
  if (points.length === 0) return null
  return (
    <HeroCard style={{ marginBottom: 28 }}>
      <View style={{ flexDirection: 'row', height: 48, borderRadius: 24, padding: 4, backgroundColor: 'rgba(255,255,255,0.16)' }}>
        {(['income', 'expenses'] as const).map((k) => {
          const on = mode === k
          const Icon = k === 'income' ? ArrowDownLeft : ArrowUpRight
          return (
            <Pressable
              key={k}
              onPress={() => { setMode(k); setPicked(null) }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, borderRadius: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: on ? 'rgba(255,255,255,0.3)' : 'transparent' }}
            >
              <Icon size={16} color="#ffffff" style={{ opacity: on ? 1 : 0.8 }} />
              <Txt weight="semibold" size={15} color={on ? '#ffffff' : 'rgba(255,255,255,0.8)'}>{k === 'income' ? 'Income' : 'Expenses'}</Txt>
            </Pressable>
          )
        })}
      </View>
      <View style={{ marginTop: 22, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)' }}>
        {change !== null && (up ? <ArrowUpRight size={13} color="#fff" /> : <ArrowDownRight size={13} color="#fff" />)}
        <Txt weight="semibold" size={12.5} color="#ffffff">{change === null ? 'No earlier month' : `${Math.abs(change).toFixed(2)}%`}</Txt>
        {change !== null && <Txt size={12.5} color="rgba(255,255,255,0.8)">{active === points.length - 1 ? 'this month' : 'that month'}</Txt>}
      </View>
      <Money value={points[active].value} decimals size={44} color="#ffffff" style={{ marginTop: 8 }} />
      <TrendChart points={points} active={active} onActive={setPicked} />
      {footer}
    </HeroCard>
  )
}

/** Six months as a soft white area (the web app's EvilCharts style): dashed grid, solid line, faded fill. */
function TrendChart({ points, active, onActive, height = 170 }: { points: TrendPoint[]; active: number; onActive: (i: number) => void; height?: number }) {
  const [W, setW] = useState(320)
  const H = height
  const padX = 12
  const top = 10
  const base = H - 26
  const geo = useMemo(() => {
    const max = Math.max(...points.map((p) => p.value), 1) * 1.15
    const pts = points.map((p, i) => [padX + (i / Math.max(1, points.length - 1)) * (W - padX * 2), base - (p.value / max) * (base - top)] as const)
    // Monotone-looking curve through the points.
    let d = `M ${pts[0][0]} ${pts[0][1]}`
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1]
      const [x1, y1] = pts[i]
      const cx = (x0 + x1) / 2
      d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`
    }
    return { pts, d }
  }, [points, W, base])
  const pick = (x: number) => {
    let best = 0
    geo.pts.forEach(([px], i) => { if (Math.abs(px - x) < Math.abs(geo.pts[best][0] - x)) best = i })
    onActive(best)
  }
  const [ax, ay] = geo.pts[active]
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => top + (base - top) * f)
  return (
    <View
      style={{ marginTop: 14, marginHorizontal: -6, height: H }}
      onLayout={(e) => setW(Math.max(240, Math.round(e.nativeEvent.layout.width)))}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
      onResponderMove={(e) => pick(e.nativeEvent.locationX)}
      accessibilityLabel="Six-month trend"
    >
      <Svg width={W} height={H} pointerEvents="none">
        <Defs>
          <SvgGradient id="trendFill" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.22} />
            <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
          </SvgGradient>
        </Defs>
        {grid.map((y) => <Line key={y} x1={0} x2={W} y1={y} y2={y} stroke="#ffffff" strokeOpacity={0.16} strokeDasharray="3 3" />)}
        <Path d={`${geo.d} L ${geo.pts[geo.pts.length - 1][0]} ${base} L ${geo.pts[0][0]} ${base} Z`} fill="url(#trendFill)" />
        <Path d={geo.d} fill="none" stroke="#ffffff" strokeWidth={2} strokeLinecap="round" />
        <Line x1={ax} x2={ax} y1={top} y2={base} stroke="#ffffff" strokeOpacity={0.4} strokeWidth={1} strokeDasharray="3 3" />
        <Circle cx={ax} cy={ay} r={4.5} fill="#ffffff" />
        {points.map((p, i) => (
          <SvgText
            key={p.full}
            x={geo.pts[i][0]}
            y={H - 6}
            textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
            fontSize={11.5}
            fontFamily={i === active ? FONT.semibold : FONT.regular}
            fill="#ffffff"
            opacity={i === active ? 1 : 0.8}
          >
            {p.label}
          </SvgText>
        ))}
      </Svg>
    </View>
  )
}

/* ------------------------------------------------------------------ Category tiles */

export interface Tile { category: Category; amount: number }

/** Spending by category as soft tiles: name and icon on top, amount below (two across, four on wide screens). */
export function CategoryTiles({ tiles, limit = 6, onViewAll }: { tiles: Tile[]; limit?: number; onViewAll?: () => void }) {
  const t = useTheme()
  const wide = useIsWide()
  if (tiles.length === 0) return null
  return (
    <View style={{ marginBottom: 28 }}>
      <Heading action={onViewAll ? <LinkAction label="View all" muted onPress={onViewAll} /> : undefined}>Categories</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {tiles.slice(0, limit).map(({ category, amount }) => {
          return (
            <View key={category.id} style={{ flexBasis: wide ? '23%' : '46%', flexGrow: 1, minHeight: 112, borderRadius: 24, backgroundColor: t.scheme === 'dark' ? t.card : '#ffffff', borderWidth: 1, borderColor: t.border, padding: 16, justifyContent: 'space-between', boxShadow: t.shadow }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <Txt size={13} color={t.secondary} style={{ flex: 1 }} numberOfLines={2}>{category.name}</Txt>
                <CategoryBadgeIcon category={category} color={t.tertiary} />
              </View>
              <Money value={amount} decimals size={22} />
            </View>
          )
        })}
      </View>
    </View>
  )
}

export function CategoryBadgeIcon({ category, color, size = 20 }: { category?: Category; color: string; size?: number }) {
  const Icon = resolveIcon(category?.icon, category?.name) as unknown as typeof Check
  return <Icon size={size} color={color} strokeWidth={1.7} />
}

/* ------------------------------------------------------------------ Type tiles */

/** Giving, Needs, Wants or Savings: a round tinted icon, the amount, and its share of the month. */
export function TypeTile({ label, icon, amount, pct, color, soft }: { label: string; icon: ReactNode; amount: number; pct: number; color: string; soft: string }) {
  const t = useTheme()
  const wide = useIsWide()
  return (
    <Card style={{ flexBasis: wide ? '23%' : '46%', flexGrow: 1 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <Txt size={13} color={t.secondary} style={{ marginTop: 12 }}>{label}</Txt>
      <Txt weight="bold" size={19} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(amount)}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
        <View style={{ flex: 1 }}><Meter pct={pct} color={color} height={6} /></View>
        <Txt weight="medium" size={12} color={color}>{pct}%</Txt>
      </View>
    </Card>
  )
}

/* ------------------------------------------------------------------ First fruits */

/** Giving first: given so far against the month's target, and a button to record giving. */
export function FirstFruitsCard({ plan, givingPercent }: { plan: MonthPlan; givingPercent: number }) {
  const t = useTheme()
  const hasIncome = plan.income > 0
  const done = hasIncome && plan.givingRemaining <= 0
  const progress = plan.givingTarget > 0 ? Math.min(100, (plan.given / plan.givingTarget) * 100) : 0
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.givingSoft, alignItems: 'center', justifyContent: 'center' }}>
          <HandHeart size={20} color={t.giving} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt weight="bold" size={17}>First fruits</Txt>
          <Txt size={12} color={t.tertiary}>{givingPercent}% of what I receive, given first</Txt>
        </View>
      </View>
      {hasIncome ? (
        <>
          <Txt weight="bold" size={28} style={{ fontVariant: ['tabular-nums'] }}>
            {formatCurrency(plan.given)}
            <Txt weight="medium" size={15} color={t.tertiary}> of {formatCurrency(plan.givingTarget)}</Txt>
          </Txt>
          <View style={{ marginVertical: 12 }}><Meter pct={progress} color={t.giving} /></View>
          {done ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Check size={16} color={t.giving} />
              <Txt weight="medium" size={14} color={t.giving}>Given faithfully this month</Txt>
            </View>
          ) : (
            <Txt size={14} color={t.secondary}>{formatCurrency(plan.givingRemaining)} still to give this month</Txt>
          )}
        </>
      ) : (
        <Txt size={14} color={t.secondary} style={{ lineHeight: 21 }}>Record your income and your first fruits are set aside for God before anything else.</Txt>
      )}
      <Button
        title={done || !hasIncome ? 'Record giving' : 'Give now'}
        variant={done || !hasIncome ? 'secondary' : 'primary'}
        onPress={() => router.push({ pathname: '/add', params: { type: 'giving', ...(plan.givingRemaining > 0 ? { amount: String(Math.round(plan.givingRemaining)) } : {}) } })}
        style={{ marginTop: 16 }}
      />
    </Card>
  )
}

/* ------------------------------------------------------------------ Budgets */

/** This month's budgets: the overall plan and the most-used category limits, with a way into Budgets. */
export function BudgetSummaryCard({ expenses, categories, byId, month = new Date(), limit = 4 }: { expenses: Expense[]; categories: Category[]; byId: Map<string, Category>; month?: Date; limit?: number }) {
  const t = useTheme()
  const budgets = useEffectiveBudgets()
  const allItems = useBudgetItems()
  const progress = useMemo(() => {
    if (!budgets) return null
    const planTotal = (itemsForMonth(allItems ?? [], month) ?? []).reduce((s, i) => s + i.amount, 0)
    return budgetProgress(budgets, expenses, month, { parents: parentMap(categories), reimbursable: reimbursableIds(categories), overallLimit: planTotal })
  }, [budgets, allItems, expenses, categories, month])
  if (!progress) return null
  const has = progress.overall !== null || progress.categories.length > 0
  const open = () => openSection('budgets')
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Target size={18} color={t.accentInk} />
          <Txt weight="bold" size={17}>Budgets</Txt>
        </View>
        {has && <LinkAction label="Manage" onPress={open} />}
      </View>
      {has ? (
        <View style={{ gap: 16 }}>
          {progress.overall && <BudgetLine title="Overall spending" line={progress.overall} />}
          {progress.categories.slice(0, limit).map((b) => (
            <BudgetLine key={b.categoryId} title={byId.get(b.categoryId!)?.name ?? 'Category'} category={byId.get(b.categoryId!)} line={b} />
          ))}
          {limit > 0 && progress.categories.length > limit && <Txt size={12} color={t.tertiary}>+{progress.categories.length - limit} more in Manage</Txt>}
        </View>
      ) : (
        <>
          <Txt size={14} color={t.secondary} style={{ lineHeight: 21, marginBottom: 16 }}>Plan before you spend. Set a monthly limit and watch your progress here.</Txt>
          <Button title="Set up budgets" variant="secondary" onPress={open} />
        </>
      )}
    </Card>
  )
}

type BudgetLineData = { spent: number; limit: number; remaining: number; pct: number; status: 'ok' | 'warning' | 'over' }
function BudgetLine({ title, line, category }: { title: string; line: BudgetLineData; category?: Category }) {
  const t = useTheme()
  const color = statusColor(t, line.status)
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        {category && <CategoryBadgeIcon category={category} color={t.secondary} size={16} />}
        <Txt weight="medium" size={15}>{title}</Txt>
      </View>
      <Meter pct={line.pct} color={color} />
      <Txt size={12} color={line.status === 'ok' ? t.tertiary : color} style={{ marginTop: 6, fontVariant: ['tabular-nums'] }}>
        {formatCurrency(line.spent)} of {formatCurrency(line.limit)} · {line.remaining >= 0 ? `${formatCurrency(line.remaining)} left` : `${formatCurrency(-line.remaining)} over`}
      </Txt>
    </View>
  )
}
