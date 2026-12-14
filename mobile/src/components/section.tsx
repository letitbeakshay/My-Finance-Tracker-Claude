import { useEffect, useRef, type ReactNode } from 'react'
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native'
import { router } from 'expo-router'
import { addMonths, format, isSameMonth, subMonths } from 'date-fns'
import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, CreditCard, HandHeart, Landmark,
  LayoutDashboard, Moon, PiggyBank, ReceiptText, Share2, Sun, Target, type LucideIcon,
} from 'lucide-react-native'
import { HeroCard, Pill, Txt, useIsWide } from '@/components/ui'
import { Money } from '@/components/home'
import { greeting } from '@/lib/month'
import { setScheme, useTheme } from '@/theme'

/** The Dashboard's sections, in the web app's order and with its icons. */
export type Section = 'overview' | 'budgets' | 'stewardship' | 'reimbursements' | 'transactions' | 'income' | 'expenses' | 'savings' | 'loans' | 'accounts'

export const SECTIONS: { value: Section; label: string; icon: LucideIcon }[] = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'budgets', label: 'Budgets', icon: Target },
  { value: 'stewardship', label: 'Stewardship', icon: HandHeart },
  { value: 'reimbursements', label: 'Reimbursements', icon: ReceiptText },
  { value: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { value: 'income', label: 'Income', icon: ArrowDownLeft },
  { value: 'expenses', label: 'Expenses', icon: ArrowUpRight },
  { value: 'savings', label: 'Savings', icon: PiggyBank },
  { value: 'loans', label: 'Loans', icon: Landmark },
  { value: 'accounts', label: 'Cards & accounts', icon: CreditCard },
]

export const isSection = (v: unknown): v is Section => SECTIONS.some((s) => s.value === v)

/** Opens the Dashboard on one section (Home's Budgets and Stewardship buttons, "View all" links). */
export function openSection(section: Section) {
  router.navigate({ pathname: '/dashboard', params: { section } })
}

/** The round Sun / Moon button, as on the web. */
export function ThemeToggle() {
  const t = useTheme()
  const toDark = t.scheme === 'light'
  return (
    <Pressable
      onPress={() => setScheme(toDark ? 'dark' : 'light')}
      accessibilityRole="button"
      accessibilityLabel={toDark ? 'Switch to dark theme' : 'Switch to light theme'}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.75 : 1 })}
    >
      {toDark ? <Moon size={18} color={t.secondary} /> : <Sun size={18} color={t.secondary} />}
    </Pressable>
  )
}

/** "‹ December 2026 ›": bold month title with quiet arrows. Future months only where planning ahead (Budgets). */
export function DashMonthNav({ month, onChange, allowFuture }: { month: Date; onChange: (d: Date) => void; allowFuture?: boolean }) {
  const t = useTheme()
  const atNow = !allowFuture && isSameMonth(month, new Date())
  const tooFar = !!allowFuture && month > addMonths(new Date(), 12)
  const off = atNow || tooFar
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Pressable onPress={() => onChange(subMonths(month, 1))} accessibilityRole="button" accessibilityLabel="Previous month" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        <ChevronLeft size={18} color={t.tertiary} strokeWidth={2.2} />
      </Pressable>
      <Txt weight="bold" size={26} style={{ letterSpacing: -0.6, textAlign: 'center' }} numberOfLines={1}>{format(month, 'MMMM yyyy')}</Txt>
      <Pressable onPress={() => !off && onChange(addMonths(month, 1))} disabled={off} accessibilityRole="button" accessibilityLabel="Next month" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}>
        <ChevronRight size={18} color={t.tertiary} strokeWidth={2.2} />
      </Pressable>
    </View>
  )
}

/**
 * The Dashboard header, the same as the web app's: a greeting on Overview; elsewhere the month with
 * "+ Income", share and "+ Loan" buttons.
 */
export function DashHeader({ section, month, onMonth, name, onAddLoan }: { section: Section; month: Date; onMonth: (d: Date) => void; name?: string | null; onAddLoan: () => void }) {
  const t = useTheme()
  const wide = useIsWide()
  const overview = section === 'overview'
  return (
    <View style={{ gap: 16, marginBottom: 24, flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'center' : 'stretch', justifyContent: 'space-between' }}>
      {overview && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ position: 'absolute', inset: 0, backgroundColor: t.primary }} />
            <Txt weight="semibold" size={17} color={t.onPrimary}>{(name?.trim()[0] ?? 'Y').toUpperCase()}</Txt>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt size={13} color={t.tertiary}>{greeting()}</Txt>
            <Txt weight="bold" size={20} numberOfLines={1}>{name?.trim().split(/\s+/)[0] || 'Welcome back'}</Txt>
          </View>
          {!wide && <ThemeToggle />}
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginLeft: -10 }}>
        <DashMonthNav month={month} onChange={onMonth} allowFuture={section === 'budgets'} />
        {!overview && !wide && <ThemeToggle />}
      </View>
      {!overview && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <HeadButton label="+ Income" primary onPress={() => router.push({ pathname: '/add', params: { kind: 'income' } })} />
          <Pressable onPress={() => router.push({ pathname: '/report', params: { month: format(month, 'yyyy-MM') } })} accessibilityRole="button" accessibilityLabel="Share this month" style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 16, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.75 : 1 })}>
            <Share2 size={18} color={t.text} />
          </Pressable>
          <HeadButton label="+ Loan" onPress={onAddLoan} />
        </View>
      )}
    </View>
  )
}

function HeadButton({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  const t = useTheme()
  const wide = useIsWide()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({ flex: wide ? undefined : 1, height: 44, paddingHorizontal: 20, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? t.primary : t.surface, borderWidth: primary ? 0 : 1, borderColor: t.border, opacity: pressed ? 0.85 : 1 })}
    >
      <Txt weight="semibold" size={15} color={primary ? t.onPrimary : t.text}>{label}</Txt>
    </Pressable>
  )
}

/**
 * The section switcher: a scrolling row of pills on phones, a slim icon rail on wide screens (as on the web).
 * The chosen pill is scrolled into view.
 */
export function SectionNav({ value, onChange, counts }: { value: Section; onChange: (s: Section) => void; counts?: Partial<Record<Section, number>> }) {
  const t = useTheme()
  const wide = useIsWide()
  const scroller = useRef<ScrollViewInstance>(null)
  const xs = useRef<Partial<Record<Section, { x: number; w: number }>>>({})
  const viewW = useRef(0)

  function showChosen() {
    const at = xs.current[value]
    if (at && viewW.current) requestAnimationFrame(() => scroller.current?.scrollTo({ x: Math.max(0, at.x - (viewW.current - at.w) / 2), animated: false }))
  }

  useEffect(() => {
    const at = xs.current[value]
    if (at && viewW.current) scroller.current?.scrollTo({ x: Math.max(0, at.x - (viewW.current - at.w) / 2), animated: true })
  }, [value])

  if (wide) {
    return (
      <View style={{ width: 56, alignSelf: 'flex-start', padding: 6, gap: 4, borderRadius: 16, borderWidth: 1, borderColor: t.border, backgroundColor: t.card }}>
        {SECTIONS.map(({ value: v, label, icon: Icon }) => {
          const on = v === value
          return (
            <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} style={({ pressed }) => ({ height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.accentSoft : pressed ? t.surface : 'transparent' })}>
              <Icon size={18} strokeWidth={2.2} color={on ? t.accentInk : t.secondary} />
            </Pressable>
          )
        })}
      </View>
    )
  }

  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(e) => {
        viewW.current = e.nativeEvent.layout.width
        showChosen()
      }}
      // Pills are measured before the row is, so show the chosen one again once the sizes settle.
      onContentSizeChange={showChosen}
      style={{ marginHorizontal: -20, marginBottom: 20, flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingBottom: 4 }}
    >
      {SECTIONS.map(({ value: v, label, icon: Icon }) => {
        const on = v === value
        const count = counts?.[v]
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            onLayout={(e) => {
              xs.current[v] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width }
              // Opened straight on a section: show its pill.
              if (on && viewW.current) scroller.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - (viewW.current - e.nativeEvent.layout.width) / 2), animated: false })
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accentSoft : t.surface, opacity: pressed ? 0.8 : 1 })}
          >
            <Icon size={18} strokeWidth={2.2} color={on ? t.accentInk : t.text} />
            <Txt weight="medium" size={15} color={on ? t.accentInk : t.text}>{label}</Txt>
            {count != null && <Txt size={12} color={on ? t.accentInk : t.tertiary}>{count}</Txt>}
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

/** A web-style card heading: bold title, small grey note, optional button on the right. */
export function CardHead({ title, note, action, style }: { title: string; note?: string; action?: ReactNode; style?: object }) {
  const t = useTheme()
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, style]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt weight="bold" size={17}>{title}</Txt>
        {note ? <Txt size={12} color={t.tertiary}>{note}</Txt> : null}
      </View>
      {action}
    </View>
  )
}

/** The web's small square-cornered buttons in card headers ("+ Add item", "+ Category"). */
export function SmallButton({ label, onPress, primary, icon }: { label: string; onPress: () => void; primary?: boolean; icon?: ReactNode }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ height: 40, paddingLeft: icon ? 12 : 16, paddingRight: 16, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: primary ? t.primary : t.surface, borderWidth: primary ? 0 : 1, borderColor: t.border, opacity: pressed ? 0.85 : 1 })}>
      {icon}
      <Txt weight="semibold" size={14} color={primary ? t.onPrimary : t.text}>{label}</Txt>
    </Pressable>
  )
}

/** The web's soft "+ Add" pill in card headers (Loans, Cards & accounts). */
export function SoftPill({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ height: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: t.accentSoft, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
      <Txt weight="semibold" size={14} color={t.accentInk}>{label}</Txt>
    </Pressable>
  )
}

/** The web's green headline panel: label, frosted pill, a big amount with "of …" beside it. */
export function Hero({ label, value, of, pill, children }: { label: string; value: number; of?: string; pill?: string; children?: ReactNode }) {
  return (
    <HeroCard>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <Txt weight="semibold" size={13} color="rgba(255,255,255,0.8)">{label}</Txt>
        {pill ? <Pill color="#ffffff" bg="rgba(255,255,255,0.18)">{pill}</Pill> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', marginTop: 12 }}>
        <Money value={value} size={42} color="#ffffff" decimals={false} />
        {of ? <Txt weight="medium" size={17} color="rgba(255,255,255,0.8)" style={{ marginLeft: 8 }}>{of}</Txt> : null}
      </View>
      {children}
    </HeroCard>
  )
}

/** Two or three small figures in a hero ("Left", "Per day", "Days left"). */
export function HeroStats({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
      {items.map((x) => (
        <View key={x.label} style={{ flex: 1 }}>
          <Txt size={12} color="rgba(255,255,255,0.8)">{x.label}</Txt>
          <Txt weight="bold" size={18} color="#ffffff" style={{ marginTop: 2, fontVariant: ['tabular-nums'] }}>{x.value}</Txt>
        </View>
      ))}
    </View>
  )
}

/** "‹ Savings": the web's small back link above a detail view. */
export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', height: 40, marginBottom: 8 }}>
      <ChevronLeft size={18} color={t.secondary} />
      <Txt weight="medium" size={15} color={t.secondary}>{label}</Txt>
    </Pressable>
  )
}
