import { useState, type ReactNode } from 'react'
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, TextInput, View, useWindowDimensions } from 'react-native'
import { router } from 'expo-router'
import { addMonths, format, isSameMonth, subMonths } from 'date-fns'
import { ChevronLeft, ChevronRight, X, type LucideIcon } from 'lucide-react-native'
import { BlurView } from 'expo-blur'
import { IconChip, NO_OUTLINE, PageHeader, Txt } from '@/components/ui'
import { FONT, RADIUS, WIDE, useTheme } from '@/theme'

/* ------------------------------------------------------------------ Navigation */

/** Back to the previous screen, or Home when the page was opened directly (a web link). */
export function goBack() {
  if (router.canGoBack()) router.back()
  else router.replace('/')
}

/** The page header with a working back button. */
export function BackHeader({ title, right, compact }: { title: string; right?: ReactNode; compact?: boolean }) {
  return <PageHeader title={title} onBack={goBack} right={right} compact={compact} />
}

/* ------------------------------------------------------------------ Chips and choices */

/** A rounded choice chip; green when picked. */
export function Choice({ label, active, onPress, icon, disabled }: { label: string; active: boolean; onPress: () => void; icon?: ReactNode; disabled?: boolean }) {
  const t = useTheme()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingLeft: icon ? 6 : 14, paddingRight: 14, paddingVertical: 4, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: active ? t.accent : t.border, backgroundColor: active ? t.accentSoft : t.scheme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.8)', opacity: disabled ? 0.4 : pressed ? 0.8 : 1 })}
    >
      {icon}
      <Txt weight={active ? 'semibold' : 'medium'} size={14} color={active ? t.accentInk : t.text}>{label}</Txt>
    </Pressable>
  )
}

/** Chips that wrap onto the next line. */
export function ChoiceRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
}

/** Two to four options in one pill (Expense | Income). */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; icon?: LucideIcon }[]; onChange: (v: T) => void }) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', padding: 4, borderRadius: RADIUS.pill, backgroundColor: t.surface }}>
      {options.map((o) => {
        const on = o.value === value
        const Icon = o.icon
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, height: 42, borderRadius: RADIUS.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: on ? t.primary : 'transparent' }}>
            {Icon && <Icon size={16} color={on ? t.onPrimary : t.secondary} />}
            <Txt weight="semibold" size={14} color={on ? t.onPrimary : t.secondary}>{o.label}</Txt>
          </Pressable>
        )
      })}
    </View>
  )
}

/* ------------------------------------------------------------------ Fields */

/** A labelled text field. `money` gives a number keypad and the currency look. */
export function Input({ label, value, onChangeText, placeholder, money, multiline, autoFocus, hint }: { label?: string; value: string; onChangeText: (v: string) => void; placeholder?: string; money?: boolean; multiline?: boolean; autoFocus?: boolean; hint?: string }) {
  const t = useTheme()
  const [focus, setFocus] = useState(false)
  return (
    <View style={{ gap: 6 }}>
      {label && <Txt size={13} color={t.secondary}>{label}</Txt>}
      <TextInput
        value={value}
        onChangeText={(v) => onChangeText(money ? v.replace(/[^0-9.]/g, '') : v)}
        keyboardType={money ? 'decimal-pad' : 'default'}
        placeholder={placeholder}
        placeholderTextColor={t.tertiary}
        multiline={multiline}
        autoFocus={autoFocus}
        accessibilityLabel={label ?? placeholder}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[NO_OUTLINE, { minHeight: multiline ? 92 : 52, borderRadius: 18, paddingHorizontal: 16, paddingVertical: multiline ? 12 : 0, textAlignVertical: multiline ? 'top' : 'center', fontFamily: money ? FONT.medium : FONT.regular, fontSize: 16, color: t.text, backgroundColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: focus ? t.accent : t.border }]}
      />
      {hint && <Txt size={12} color={t.tertiary}>{hint}</Txt>}
    </View>
  )
}

/** "1,200.50" -> 1200.5; anything unreadable -> NaN. */
export const toAmount = (s: string) => Number(String(s).replace(/,/g, '').trim() || NaN)
/** A number for a text field ('' for nothing). */
export const fromAmount = (n?: number | null) => (n == null || !isFinite(n) ? '' : String(n))

/* ------------------------------------------------------------------ Progress */

export function Meter({ pct, color, height = 8, track }: { pct: number; color: string; height?: number; track?: string }) {
  const t = useTheme()
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track ?? t.surface, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: '100%', borderRadius: height / 2, backgroundColor: color }} />
    </View>
  )
}

/** Green when fine, amber near the limit, red when over. */
export function statusColor(t: ReturnType<typeof useTheme>, status: 'ok' | 'warning' | 'over') {
  return status === 'over' ? t.danger : status === 'warning' ? t.warning : t.positive
}

/* ------------------------------------------------------------------ Lists */

/** One tappable line in a card list: icon, title, subtitle, value and a chevron. */
export function ListRow({ icon, title, subtitle, value, valueColor, onPress, divider, chevron = !!onPress, right }: { icon?: ReactNode; title: string; subtitle?: string; value?: string; valueColor?: string; onPress?: () => void; divider?: boolean; chevron?: boolean; right?: ReactNode }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 12, minHeight: 58, borderTopWidth: divider ? 1 : 0, borderColor: t.border, opacity: pressed ? 0.7 : 1 })}>
      {icon}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt weight="medium" size={15} numberOfLines={1}>{title}</Txt>
        {subtitle ? <Txt size={12.5} color={t.tertiary} numberOfLines={2}>{subtitle}</Txt> : null}
      </View>
      {value ? <Txt weight="semibold" size={15} color={valueColor ?? t.text} style={{ fontVariant: ['tabular-nums'] }}>{value}</Txt> : null}
      {right}
      {chevron && <ChevronRight size={17} color={t.tertiary} />}
    </Pressable>
  )
}

/** A round icon in a soft chip, for list rows. */
export function RowIcon({ icon: Icon, color, bg }: { icon: LucideIcon; color?: string; bg?: string }) {
  const t = useTheme()
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: bg ?? (t.scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.85)'), borderWidth: bg ? 0 : 1, borderColor: t.border }}>
      <Icon size={18} color={color ?? t.secondary} strokeWidth={1.7} />
    </View>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  const t = useTheme()
  return <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 22, paddingHorizontal: 12, lineHeight: 20 }}>{children}</Txt>
}

/** Small grey heading above a card. */
export function Label({ children }: { children: ReactNode }) {
  const t = useTheme()
  return <Txt size={13} color={t.secondary} style={{ marginBottom: 8, marginLeft: 4 }}>{children}</Txt>
}

/* ------------------------------------------------------------------ Month */

export function MonthNav({ month, onChange }: { month: Date; onChange: (d: Date) => void }) {
  const t = useTheme()
  const now = new Date()
  const atNow = isSameMonth(month, now)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, marginBottom: 18 }}>
      <IconChip label="Previous month" size={38} onPress={() => onChange(subMonths(month, 1))}>
        <ChevronLeft size={18} color={t.text} strokeWidth={1.8} />
      </IconChip>
      <Txt weight="medium" size={16} style={{ minWidth: 130, textAlign: 'center' }}>{format(month, 'MMMM yyyy')}</Txt>
      <IconChip label="Next month" size={38} onPress={() => !atNow && onChange(addMonths(month, 1))} style={{ opacity: atNow ? 0.35 : 1 }}>
        <ChevronRight size={18} color={t.text} strokeWidth={1.8} />
      </IconChip>
    </View>
  )
}

/* ------------------------------------------------------------------ Sheet */

/**
 * A sheet that slides up from the bottom on phones, and a centred dialog on wide screens.
 * The content scrolls, so long forms fit on small phones.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const t = useTheme()
  const { width, height } = useWindowDimensions()
  const wide = width >= WIDE
  return (
    <Modal visible={open} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <Pressable onPress={onClose} accessibilityLabel="Close" style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(10,20,12,0.35)' }}>
          {Platform.OS === 'ios' && <BlurView intensity={8} style={{ flex: 1 }} />}
        </Pressable>
        <View style={{ width: '100%', maxWidth: wide ? 560 : undefined, maxHeight: height * (wide ? 0.86 : 0.92), backgroundColor: t.bg, experimental_backgroundImage: 'linear-gradient(180deg, #E6F4EC 0px, #F3F4F1 150px)', borderRadius: RADIUS.sheet, borderBottomLeftRadius: wide ? RADIUS.sheet : 0, borderBottomRightRadius: wide ? RADIUS.sheet : 0, boxShadow: '0px -10px 40px -18px rgba(20,20,30,0.4)', overflow: 'hidden' }}>
          {!wide && <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: t.border, marginTop: 10 }} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: wide ? 20 : 12, paddingBottom: 6 }}>
            <Txt weight="semibold" size={22} style={{ flex: 1, letterSpacing: -0.3 }} numberOfLines={2}>{title}</Txt>
            <IconChip label="Close" size={44} onPress={onClose}>
              <X size={17} color={t.text} strokeWidth={1.8} />
            </IconChip>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 34, gap: 16 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

/* ------------------------------------------------------------------ Dialogs */

/** Asks before something that cannot be undone. Resolves true when confirmed. */
export function confirm(title: string, message: string, okLabel = 'Delete', destructive = true): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`))
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: okLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  )
}

export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') window.alert(message ? `${title}\n\n${message}` : title)
  else Alert.alert(title, message)
}

/** Opens the share sheet (WhatsApp, mail…). On a computer browser without sharing, copies the text instead. */
export async function shareText(text: string, title?: string) {
  if (Platform.OS === 'web') {
    const nav = navigator as Navigator & { share?: (d: { text: string; title?: string }) => Promise<void> }
    if (nav.share) {
      try {
        await nav.share({ text, title })
        return
      } catch {
        /* cancelled: fall back to copying */
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      notify('Copied', 'Paste it into a message or email.')
    } catch {
      notify('Could not copy', text)
    }
    return
  }
  await Share.share({ message: text, title })
}

/** The friendly message from a failed save. */
export function errorText(e: unknown, fallback = 'Could not save. Check your internet and try again.') {
  const f = (e as { friendly?: string })?.friendly
  return f ?? fallback
}
