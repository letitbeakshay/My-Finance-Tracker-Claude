import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { Pressable, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import { format } from 'date-fns'
import { router } from 'expo-router'
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg'
import { ArrowRight, Check, HandHeart, Repeat, Target } from 'lucide-react-native'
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
import type { Category, Expense } from '@shared/types'
import { Button, Card, Txt, useIsWide } from '@/components/ui'
import { Meter, statusColor } from '@/components/kit'
import { CategoryBadge } from '@/components/rows'
import { FONT, useTheme } from '@/theme'
import { openSection } from '@/components/section'

/* ------------------------------------------------------------------ Money */

/** A big amount with light decimals, like the web app's ₹55,494.75. */
export function Money({ value, size, color, weight = 'medium', decimals, mono: forceMono, style }: { value: number; size: number; color?: string; weight?: keyof typeof FONT; decimals?: boolean; mono?: boolean; style?: StyleProp<TextStyle> }) {
  const t = useTheme()
  const c = getCurrency()
  // Big totals use DM Mono, like a receipt (the web app's .fp-amount).
  const mono = forceMono ?? size >= 24
  const show = decimals ?? !c.wholeUnits
  const abs = Math.abs(value)
  const rounded = show ? Math.round(abs * 100) / 100 : Math.round(abs)
  const whole = Math.trunc(rounded)
  const cents = show ? String(Math.round((rounded - whole) * 100)).padStart(2, '0') : ''
  return (
    <Txt weight={weight} size={size} color={color ?? t.text} numberOfLines={1} adjustsFontSizeToFit style={[{ letterSpacing: -size * 0.03, fontVariant: ['tabular-nums'] }, mono && { fontFamily: FONT.mono, letterSpacing: -size * 0.04 }, style]}>
      {value < 0 ? '−' : ''}
      {c.symbol}
      {whole.toLocaleString(c.locale)}
      {show && <Txt weight="regular" size={mono ? Math.round(size * 0.65) : size} color={color ?? t.text} style={[{ opacity: 0.5 }, mono && { fontFamily: FONT.mono }]}>.{cents}</Txt>}
    </Txt>
  )
}

/** A bold section heading outside a card ("Categories", "Recent Transactions"). */
export function Heading({ children, action, size = 17 }: { children: ReactNode; action?: ReactNode; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, paddingHorizontal: 4 }}>
      <Txt weight="semibold" size={size}>{children}</Txt>
      {action}
    </View>
  )
}

/** "See all →" link at the right of a heading. */
export function LinkAction({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Txt size={14} color={t.secondary}>{label}</Txt>
      <ArrowRight size={15} color={t.secondary} strokeWidth={1.7} />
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
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 14, height: 44, borderRadius: 22, backgroundColor: t.card, borderWidth: t.scheme === 'dark' ? 1 : 0, borderColor: t.border, opacity: busy === f.key ? 0.6 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] })}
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

/* ------------------------------------------------------------------ Striped bars */

/** Fine diagonal stripes filling their box (the reference apps' unpicked bars). */
export function Hatch() {
  const t = useTheme()
  const id = 'h' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const dark = t.scheme === 'dark'
  return (
    <Svg width="100%" height="100%" style={{ position: 'absolute', inset: 0 }} pointerEvents="none">
      <Defs>
        <Pattern id={id} patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
          <Line x1={0} y1={0} x2={0} y2={6} stroke={dark ? 'rgba(255,255,255,0.14)' : 'rgba(20,20,22,0.14)'} strokeWidth={3} />
        </Pattern>
      </Defs>
      <Rect x={0} y={0} width="100%" height="100%" fill={dark ? '#232327' : '#e9e9ed'} />
      <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}

export interface StripeBar { label: string; value: number }

/** Striped bars with one picked out in solid black and its amount above it. Tap a bar to pick it. */
export function StripeBars({ bars, height = 150, style }: { bars: StripeBar[]; height?: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme()
  const [picked, setPicked] = useState(bars.length - 1)
  const max = Math.max(...bars.map((b) => b.value), 1)
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: height + 56 }, style]} accessibilityLabel="Spending by period">
      {bars.map((b, i) => {
        const on = i === picked
        const h = Math.max(b.value > 0 ? 10 : 6, (b.value / max) * height)
        return (
          <Pressable
            key={i}
            onPress={() => setPicked(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${b.label}: ${formatCurrency(b.value)}`}
            style={{ flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', minWidth: 0 }}
          >
            {on && (
              <View style={{ position: 'absolute', bottom: h + 30, width: 96, alignItems: 'center', zIndex: 2 }} pointerEvents="none">
                <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: t.primary }}>
                  <Txt weight="medium" size={11} color={t.onPrimary} numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(Math.round(b.value))}</Txt>
                </View>
              </View>
            )}
            <View style={{ width: '100%', maxWidth: 38, height: h, borderRadius: 10, overflow: 'hidden', backgroundColor: on ? t.primary : 'transparent' }}>
              {!on && <Hatch />}
            </View>
            <Txt weight={on ? 'semibold' : 'regular'} size={12} color={on ? t.text : t.tertiary} style={{ marginTop: 8, height: 18, lineHeight: 18 }} numberOfLines={1}>{b.label}</Txt>
          </Pressable>
        )
      })}
    </View>
  )
}

/* ------------------------------------------------------------------ Action tiles */

/** Square buttons with a label under each (Expense, Income, Give, Dashboard). The first one is solid. */
export function ActionTiles({ items }: { items: { label: string; icon: (color: string) => ReactNode; onPress: () => void; solid?: boolean }[] }) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', gap: 12, marginBottom: 32 }}>
      {items.map((a) => (
        <Pressable key={a.label} onPress={a.onPress} accessibilityRole="button" accessibilityLabel={a.label} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
          {({ pressed }) => (
            <>
              <View style={{ width: '100%', maxWidth: 68, aspectRatio: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: a.solid ? t.primary : t.card, borderWidth: t.scheme === 'dark' && !a.solid ? 1 : 0, borderColor: t.border, transform: [{ scale: pressed ? 0.95 : 1 }] }}>
                {a.icon(a.solid ? t.onPrimary : t.text)}
              </View>
              <Txt size={13} color={t.secondary}>{a.label}</Txt>
            </>
          )}
        </Pressable>
      ))}
    </View>
  )
}

/** Black pills to switch between a few views ("7 days / 6 months", "Overview / Categories / Explore"). */
export function PillTabs<T extends string>({ value, options, onChange, style, fill }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; style?: StyleProp<ViewStyle>; fill?: boolean }) {
  const t = useTheme()
  return (
    <View accessibilityRole="tablist" style={[{ flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: t.surface, alignSelf: 'flex-start' }, style]}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: fill ? 1 : undefined, height: fill ? 40 : 32, paddingHorizontal: 14, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.primary : 'transparent' }}>
            <Txt weight="medium" size={fill ? 14 : 13} color={on ? t.onPrimary : t.secondary}>{o.label}</Txt>
          </Pressable>
        )
      })}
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
      <Heading action={onViewAll ? <LinkAction label="See all" onPress={onViewAll} /> : undefined}>Categories</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {tiles.slice(0, limit).map(({ category, amount }) => {
          return (
            <View key={category.id} style={{ flexBasis: wide ? '23%' : '46%', flexGrow: 1, minWidth: 0, minHeight: 112, borderRadius: 24, backgroundColor: t.card, borderWidth: t.scheme === 'dark' ? 1 : 0, borderColor: t.border, padding: 16, justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <Txt size={14} color={t.secondary} style={{ flex: 1 }} numberOfLines={2}>{category.name}</Txt>
                <CategoryBadgeIcon category={category} color={t.tertiary} />
              </View>
              <Money value={amount} decimals size={22} mono />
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
          <Txt weight="medium" size={28} style={{ fontFamily: FONT.mono, letterSpacing: -1.1 }}>
            {formatCurrency(plan.given)}
            <Txt weight="medium" size={15} color={t.tertiary} style={{ letterSpacing: 0 }}> of {formatCurrency(plan.givingTarget)}</Txt>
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
