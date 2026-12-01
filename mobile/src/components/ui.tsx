import type { ReactNode } from 'react'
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
import { FONT, GREEN_GRADIENT, HERO_GRADIENT, RADIUS, WIDE, useTheme } from '@/theme'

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
  const wide = width >= WIDE
  const pad = width < 380 ? 16 : wide ? 32 : 20
  const inner = (
    <View style={{ width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: pad, paddingTop: insets.top + (wide ? 28 : 12), paddingBottom: bottomSpace && !wide ? insets.bottom + 120 : insets.bottom + 32 }}>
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

/** The green glow behind every page: two soft round clouds at the top and a fade at the bottom (SVG, so it
 * looks the same on iOS, Android and the web). */
export function Glow() {
  const t = useTheme()
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="g1" cx="10%" cy="0%" rx="55%" ry="38%" fx="10%" fy="0%">
            <Stop offset="0" stopColor={t.glowA} />
            <Stop offset="1" stopColor={t.glowA} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="g2" cx="92%" cy="0%" rx="50%" ry="34%" fx="92%" fy="0%">
            <Stop offset="0" stopColor={t.glowB} />
            <Stop offset="1" stopColor={t.glowB} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="g3" cx="50%" cy="100%" rx="80%" ry="35%" fx="50%" fy="100%">
            <Stop offset="0" stopColor={t.glowBottom} />
            <Stop offset="1" stopColor={t.glowBottom} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#g1)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#g2)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#g3)" />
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

/** The misty green headline card (hero). Its text is white in both themes. */
export function HeroCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ borderRadius: RADIUS.card, overflow: 'hidden', boxShadow: '0px 18px 40px -20px rgba(31,90,50,0.6)' }, style]}>
      <LinearGradient colors={HERO_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(235,248,225,0.45)', 'transparent']} start={{ x: 1, y: 0 }} end={{ x: 0.4, y: 0.6 }} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', width: 260, height: 260, right: -90, bottom: -140, borderRadius: 999, borderWidth: 32, borderColor: 'rgba(255,255,255,0.07)' }} />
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
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.85)', borderWidth: 1, borderColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.08)' : t.border },
        pressed && { transform: [{ scale: 0.95 }] },
        style,
      ]}
    >
      {children}
    </Pressable>
  )
}

/** A full-width pill button. `variant="gradient"` is the green brand gradient. */
export function Button({ title, onPress, variant = 'primary', disabled, loading, icon, style }: { title: string; onPress?: () => void; variant?: 'primary' | 'gradient' | 'secondary' | 'danger'; disabled?: boolean; loading?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle> } & Pick<PressableProps, 'accessibilityHint'>) {
  const t = useTheme()
  const fg = variant === 'secondary' ? t.text : variant === 'danger' ? t.danger : variant === 'gradient' ? '#ffffff' : t.onPrimary
  const bg = variant === 'secondary' ? t.surface : variant === 'danger' ? 'transparent' : t.primary
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [
        { height: 54, borderRadius: RADIUS.pill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: variant === 'gradient' ? undefined : bg, borderWidth: variant === 'secondary' ? 1 : 0, borderColor: t.border, opacity: disabled ? 0.45 : 1 },
        pressed && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {variant === 'gradient' && <LinearGradient colors={GREEN_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 1 }}>
        {loading ? <ActivityIndicator color={fg} /> : icon}
        {!loading && <Txt weight="semibold" size={16} color={fg}>{title}</Txt>}
      </View>
    </Pressable>
  )
}

/** A round gradient circle with an icon, for the main action (Add expense). */
export function GradientCircle({ size = 56, children }: { size?: number; children: ReactNode }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 10px 24px -10px rgba(47,91,56,0.7)' }}>
      <LinearGradient colors={GREEN_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={{ zIndex: 1 }}>{children}</View>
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
  return useWindowDimensions().width >= WIDE
}
