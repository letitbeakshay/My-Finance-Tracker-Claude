import { createContext, useContext, type ReactNode } from 'react'
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowLeft } from 'lucide-react-native'
import { ACTION_GRADIENT, BAND, FONT, HERO_GRADIENT, RADIUS, WIDE, useTheme } from '@/theme'
import { useTopTint } from '@shared/lib/topTint'

/* ------------------------------------------------------------------ Text */

type Weight = keyof typeof FONT
export function Txt({ weight = 'regular', size = 15, color, style, ...props }: TextProps & { weight?: Weight; size?: number; color?: string }) {
  const t = useTheme()
  return <Text {...props} style={[{ fontFamily: FONT[weight], fontSize: size, color: color ?? t.text }, style]} />
}

/** Large amounts: Geist semibold, tight letter spacing, even-width digits. */
export function BigNumber({ children, size = 44, color, style }: { children: ReactNode; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const t = useTheme()
  return (
    <Text style={[{ fontFamily: FONT.semibold, fontSize: size, letterSpacing: -size * 0.04, color: color ?? t.text, fontVariant: ['tabular-nums'] }, style]} numberOfLines={1} adjustsFontSizeToFit>
      {children}
    </Text>
  )
}

/* ------------------------------------------------------------------ Page */

/**
 * A scrolling page on the soft mint glow. On wide screens the content is centred with a sensible width.
 * `bottomSpace` leaves room for the floating tab bar on phones.
 */
export function Screen({ children, scroll = true, bottomSpace = true, maxWidth = 1180, glow = 'mint', footer }: { children: ReactNode; scroll?: boolean; bottomSpace?: boolean; maxWidth?: number; /** Peach while adding an expense, mint everywhere else. */ glow?: 'mint' | 'peach'; /** Pinned under the scrolling content (the add screens' Back / Next bar). */ footer?: ReactNode }) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const column = useContext(ColumnContext)
  const wide = !column && width >= WIDE
  const pad = width < 380 ? 16 : wide ? 32 : 20
  const inner = (
    <View style={{ width: '100%', maxWidth: column ? COLUMN : maxWidth, alignSelf: 'center', paddingHorizontal: pad, paddingTop: insets.top + (wide ? 28 : 12), paddingBottom: bottomSpace && !wide ? insets.bottom + 120 : insets.bottom + 32 }}>
      {children}
    </View>
  )
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <TopTint tone={glow} />
      <Glow tone={glow} />
      {scroll ? <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">{inner}</ScrollView> : inner}
      {footer ? <View style={{ width: '100%', maxWidth: column ? COLUMN : maxWidth, alignSelf: 'center', paddingHorizontal: pad, paddingTop: 12, paddingBottom: insets.bottom + 20, backgroundColor: t.bg }}>{footer}</View> : null}
    </View>
  )
}

/** On the web build, the bar above the page (the phone's status bar) takes the glow's top colour. */
function TopTint({ tone }: { tone: 'mint' | 'peach' }) {
  useTopTint(tone === 'peach' ? '#f6d3cb' : '#cfefdd', '#cfefdd')
  return null
}

/** The add-expense screens glow peach instead of mint. */
const PEACH_BAND = ['#F6D3CB', 'rgba(247,220,213,0.65)', 'rgba(243,244,241,0)'] as const

/** The soft mint glow at the top of every page, fading into the ground. */
export function Glow({ tone = 'mint' }: { tone?: 'mint' | 'peach' }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 300 }}>
      <LinearGradient colors={tone === 'peach' ? PEACH_BAND : BAND.light} locations={[0, 0.45, 1]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>
  )
}

/* ------------------------------------------------------------------ Cards */

/** A white card, radius 22, with the faintest shadow. */
export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const t = useTheme()
  return (
    <View style={[{ borderRadius: RADIUS.card, backgroundColor: t.card, boxShadow: t.shadow }, padded && { padding: 20 }, style]}>
      {children}
    </View>
  )
}

/** The backdrop of headline cards: the deep green panel with a soft light in its top right corner. */
export function HeroFill(_props: { dark?: boolean }) {
  void _props
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={HERO_GRADIENT} locations={[0, 0.55, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(140,205,168,0.45)', 'rgba(140,205,168,0)']} start={{ x: 1, y: 0 }} end={{ x: 0.45, y: 0.6 }} style={StyleSheet.absoluteFill} />
    </View>
  )
}

/** The headline card: the green panel. Its text is white. */
export function HeroCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ borderRadius: RADIUS.hero, overflow: 'hidden' }, style]}>
      <HeroFill />
      <View style={{ padding: 22, zIndex: 1 }}>{children}</View>
    </View>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, minHeight: 44 }}>
      <Txt weight="semibold" size={19} style={{ letterSpacing: -0.3 }}>{children}</Txt>
      {action}
    </View>
  )
}

/* ------------------------------------------------------------------ Buttons */

/** A round white icon button, 44 across (back, close, bell, profile). */
export function IconChip({ children, onPress, size = 44, label, style }: { children: ReactNode; onPress?: () => void; size?: number; label: string; style?: StyleProp<ViewStyle> }) {
  const t = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.card },
        pressed && { transform: [{ scale: 0.95 }] },
        style,
      ]}
    >
      {children}
    </Pressable>
  )
}

/** A full-width pill button. `variant="gradient"` is the green brand gradient. */
export function Button({ title, onPress, variant = 'primary', disabled, loading, icon, style, textColor }: { title: string; onPress?: () => void; variant?: 'primary' | 'gradient' | 'secondary' | 'danger'; disabled?: boolean; loading?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle>; textColor?: string } & Pick<PressableProps, 'accessibilityHint'>) {
  const t = useTheme()
  const fg = textColor ?? (variant === 'secondary' ? t.text : variant === 'danger' ? t.danger : t.onPrimary)
  // Main actions are the green gradient; secondary is a white pill.
  const green = variant === 'primary' || variant === 'gradient'
  const bg = variant === 'secondary' ? t.card : variant === 'danger' ? 'transparent' : t.primary
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [
        { height: 54, borderRadius: RADIUS.pill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: bg, opacity: disabled ? 0.45 : 1 },
        green && { boxShadow: 'inset 0px 1px 0px rgba(214,245,190,0.55), 0px 4px 12px rgba(39,85,66,0.2)' },
        pressed && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {green && <LinearGradient colors={ACTION_GRADIENT} style={StyleSheet.absoluteFill} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 1 }}>
        {loading ? <ActivityIndicator color={fg} /> : icon}
        {!loading && <Txt weight="semibold" size={16} color={fg}>{title}</Txt>}
      </View>
    </Pressable>
  )
}

/** A green gradient button face with an icon, for the main action (Add expense). Round unless a width is given. */
export function GradientCircle({ size = 56, width, children }: { size?: number; width?: number; children: ReactNode }) {
  return (
    <View style={{ width: width ?? size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: 'inset 0px 1px 0px rgba(214,245,190,0.55), 0px 4px 12px rgba(39,85,66,0.2)' }}>
      <LinearGradient colors={ACTION_GRADIENT} style={StyleSheet.absoluteFill} />
      <View style={{ zIndex: 1 }}>{children}</View>
    </View>
  )
}

/* ------------------------------------------------------------------ Header */

/** Full-screen page header: round white back button, centred 17 px semibold title, optional right button. */
export function PageHeader({ title, onBack, right, compact }: { title: string; onBack?: () => void; right?: ReactNode; /** A tighter gap below, for lists that start right away. */ compact?: boolean }) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: compact ? 10 : 28, gap: 8, height: 48 }}>
      <View style={{ width: 44 }}>
        {onBack && (
          <IconChip label="Back" onPress={onBack}>
            <ArrowLeft size={20} color={t.text} strokeWidth={1.8} />
          </IconChip>
        )}
      </View>
      <Txt weight="semibold" size={17} style={{ flex: 1, textAlign: 'center' }} numberOfLines={1}>{title}</Txt>
      <View style={{ width: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  )
}

/** A small rounded pill with text, e.g. "8.0%" or "Due in 3 days". */
export function Pill({ children, color, bg }: { children: ReactNode; color: string; bg: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: bg, alignSelf: 'flex-start' }}>
      {typeof children === 'string' ? <Txt weight="semibold" size={12} color={color}>{children}</Txt> : children}
    </View>
  )
}

/** Web browsers draw their own focus outline on text fields; our fields show focus with their border. */
export const NO_OUTLINE = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : undefined

export function useIsWide() {
  const column = useContext(ColumnContext)
  return useWindowDimensions().width >= WIDE && !column
}

/** Width of the centred column Expense pages use on wide screens, as on the web app's desktop. */
export const COLUMN = 560
const ColumnContext = createContext(false)

/** Lays its pages out as on a phone, in a centred column (the web app shows Expense pages this way on desktop). */
export function ColumnProvider({ on, children }: { on: boolean; children: ReactNode }) {
  return <ColumnContext.Provider value={on}>{children}</ColumnContext.Provider>
}
