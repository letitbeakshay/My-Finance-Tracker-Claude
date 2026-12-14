import { createContext, useContext, useId, type ReactNode } from 'react'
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
import { BlurView } from 'expo-blur'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronLeft } from 'lucide-react-native'
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg'
import { FONT, HERO_GRADIENT, HERO_GRADIENT_DARK, RADIUS, WIDE, useTheme } from '@/theme'

/* ------------------------------------------------------------------ Text */

type Weight = keyof typeof FONT
export function Txt({ weight = 'regular', size = 15, color, style, ...props }: TextProps & { weight?: Weight; size?: number; color?: string }) {
  const t = useTheme()
  return <Text {...props} style={[{ fontFamily: FONT[weight], fontSize: size, color: color ?? t.text }, style]} />
}

/** Large amounts: medium weight, tight letter spacing (the calm "Payno" number style). */
export function BigNumber({ children, size = 44, color, style }: { children: ReactNode; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const t = useTheme()
  return (
    <Text style={[{ fontFamily: FONT.medium, fontSize: size, letterSpacing: -size * 0.035, color: color ?? t.text, fontVariant: ['tabular-nums'] }, style]} numberOfLines={1} adjustsFontSizeToFit>
      {children}
    </Text>
  )
}

/* ------------------------------------------------------------------ Page */

/**
 * A scrolling page on the soft green glow. On wide screens the content is centred with a sensible width.
 * `bottomSpace` leaves room for the floating tab bar on phones.
 */
export function Screen({ children, scroll = true, bottomSpace = true, maxWidth = 1180 }: { children: ReactNode; scroll?: boolean; bottomSpace?: boolean; maxWidth?: number }) {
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
      <Glow />
      {scroll ? <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>{inner}</ScrollView> : inner}
    </View>
  )
}

/** A soft peach-to-lavender dawn at the top of every page (SVG, so it looks the same on iOS, Android and the web). */
export function Glow() {
  const t = useTheme()
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="g1" cx="15%" cy="0%" rx="55%" ry="26%" fx="15%" fy="0%">
            <Stop offset="0" stopColor={t.glowA} />
            <Stop offset="1" stopColor={t.glowA} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="g2" cx="85%" cy="0%" rx="60%" ry="28%" fx="85%" fy="0%">
            <Stop offset="0" stopColor={t.glowB} />
            <Stop offset="1" stopColor={t.glowB} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#g1)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#g2)" />
      </Svg>
    </View>
  )
}

/* ------------------------------------------------------------------ Cards */

/** A frosted glass card. Real blur on iOS; a translucent white elsewhere (blur is costly on Android). */
export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const t = useTheme()
  return (
    <View style={[{ borderRadius: RADIUS.card, borderWidth: 1, borderColor: t.cardEdge, boxShadow: t.shadow, overflow: Platform.OS === 'ios' ? 'hidden' : 'visible' }, style]}>
      {Platform.OS === 'ios' && <BlurView intensity={30} tint={t.scheme === 'dark' ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, { borderRadius: RADIUS.card }]} />}
      <View style={[{ borderRadius: RADIUS.card, backgroundColor: t.card, flexGrow: 1, zIndex: 1 }, padded && { padding: 20 }]}>{children}</View>
    </View>
  )
}

/** The backdrop of headline cards: near-black with a faint peach and lavender dawn in the top corner. */
export function HeroFill({ dark }: { dark?: boolean }) {
  const t = useTheme()
  const id = useId().replace(/:/g, '')
  const isDark = dark ?? t.scheme === 'dark'
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={isDark ? HERO_GRADIENT_DARK : HERO_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`p${id}`} cx="100%" cy="0%" rx="70%" ry="90%" fx="100%" fy="0%">
            <Stop offset="0" stopColor="#eea47c" stopOpacity={isDark ? 0.2 : 0.28} />
            <Stop offset="1" stopColor="#eea47c" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`l${id}`} cx="75%" cy="0%" rx="60%" ry="80%" fx="75%" fy="0%">
            <Stop offset="0" stopColor="#a096f0" stopOpacity={isDark ? 0.2 : 0.26} />
            <Stop offset="1" stopColor="#a096f0" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#p${id})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#l${id})`} />
      </Svg>
    </View>
  )
}

/** The headline card: near-black with a soft peach and lavender sheen. Its text is white in both themes. */
export function HeroCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme()
  return (
    <View style={[{ borderRadius: RADIUS.card, overflow: 'hidden', boxShadow: t.scheme === 'dark' ? 'inset 0px 0px 0px 1px rgba(255,255,255,0.06)' : '0px 12px 30px -18px rgba(20,20,30,0.55)' }, style]}>
      <HeroFill />
      <View style={{ padding: 22, zIndex: 1 }}>{children}</View>
    </View>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
      <Txt weight="semibold" size={16}>{children}</Txt>
      {action}
    </View>
  )
}

/* ------------------------------------------------------------------ Buttons */

/** A round frosted icon button (back, settings, quick actions). */
export function IconChip({ children, onPress, size = 44, label, style }: { children: ReactNode; onPress?: () => void; size?: number; label: string; style?: StyleProp<ViewStyle> }) {
  const t = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface },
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
  // "gradient" is kept as a name for the main green action, but it is one solid green now.
  const bg = variant === 'secondary' ? t.surface : variant === 'danger' ? 'transparent' : variant === 'gradient' ? t.action : t.primary
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [
        { height: 54, borderRadius: RADIUS.pill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: bg, borderWidth: variant === 'secondary' ? 1 : 0, borderColor: t.border, opacity: disabled ? 0.45 : 1 },
        pressed && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 1 }}>
        {loading ? <ActivityIndicator color={fg} /> : icon}
        {!loading && <Txt weight="semibold" size={16} color={fg}>{title}</Txt>}
      </View>
    </Pressable>
  )
}

/** A round solid-green button face with an icon, for the main action (Add expense). */
export function GradientCircle({ size = 56, children }: { size?: number; children: ReactNode }) {
  const t = useTheme()
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.action, boxShadow: '0px 8px 18px -10px rgba(47,91,56,0.6)' }}>
      {children}
    </View>
  )
}

/* ------------------------------------------------------------------ Header */

/** Full-screen page header: round back button, centred light title, optional right button. */
export function PageHeader({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 22, gap: 12 }}>
      <View style={{ width: 44 }}>
        {onBack && (
          <IconChip label="Back" onPress={onBack}>
            <ChevronLeft size={20} color={t.text} strokeWidth={1.8} />
          </IconChip>
        )}
      </View>
      <Txt size={24} style={{ flex: 1, textAlign: 'center', letterSpacing: -0.5 }} numberOfLines={1}>{title}</Txt>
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
