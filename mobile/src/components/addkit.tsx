import { useEffect, useState, type ReactNode } from 'react'
import { PanResponder, Platform, Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { format, isToday, isYesterday, parseISO } from 'date-fns'
import { CalendarDays, X } from 'lucide-react-native'
import { formatCurrency } from '@shared/lib/currency'
import { resolveIcon } from '@shared/lib/emojiIcons'
import type { Category } from '@shared/types'
import { NO_OUTLINE, Txt } from '@/components/ui'
import { FONT } from '@/theme'
import { fill, ink } from '@shared/lib/tones'

/** V2 colours used across the add screens. */
const FIXED = {
  onGreen: '#FFFFFF',
  greenDeep: '#24573F',
  greenPale: '#E6F2EB',
  close: '#D09A3E',
  shadow: '0px 1px 3px rgba(31,45,39,0.05)',
} as const
export const V2 = {
  ...FIXED,
  // Worked out when read, so they follow Light or Dark.
  get ink() { return ink('#1F2D27') },
  get muted() { return ink('#5B655F') },
  /** White cards and fields. Words on green use onGreen, which is white in both. */
  get card() { return fill('#FFFFFF') },
  /** Green behind things; greenInk is green for words and icons. */
  get green() { return fill('#317352') },
  get greenInk() { return ink('#317352') },
  get chip() { return fill('#EDF3EF') },
  /** The dark pill of Expense | Income. */
  get picked() { return fill('#1F2D28') },
  get dotOff() { return fill('#CAD6CF') },
  get disabled() { return fill('#D6E2DA') },
  get disabledText() { return ink('#7E8A83') },
  get dashed() { return fill('#C9D3CD') },
  get track() { return fill('#DCE5E0') },
  get over() { return ink('#B9432F') },
  get closeText() { return ink('#8A5A14') },
}

/** A category's icon, as everywhere on the phone. */
export function CatIcon({ category, size = 20, color }: { category?: Pick<Category, 'icon' | 'name'>; size?: number; color: string }) {
  const Icon = resolveIcon(category?.icon, category?.name) as unknown as typeof X
  return <Icon size={size} color={color} strokeWidth={1.8} />
}

/** Close, the step title and "n of 4", with the dots underneath. */
export function StepHeader({ title, step, total, onClose, right }: { title: string; step?: number; total?: number; onClose: () => void; right?: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 48, gap: 8 }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: V2.card, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.95 : 1 }] })}>
          <X size={20} color={V2.ink} />
        </Pressable>
        <Txt weight="semibold" size={17} style={{ flex: 1, textAlign: 'center' }}>{title}</Txt>
        <View style={{ width: 44, alignItems: 'flex-end' }}>
          {right ?? (step !== undefined && total ? <Txt size={14} color={V2.muted} numberOfLines={1}>{`${step + 1} of ${total}`}</Txt> : null)}
        </View>
      </View>
      {step !== undefined && total ? (
        <View accessibilityRole="image" accessibilityLabel={`Step ${step + 1} of ${total}`} style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, height: 12, alignItems: 'center' }}>
          {Array.from({ length: total }, (_, i) => (
            <View key={i} style={{ width: i === step ? 28 : 8, height: 8, borderRadius: 4, backgroundColor: i <= step ? V2.ink : V2.dotOff }} />
          ))}
        </View>
      ) : null}
    </View>
  )
}

/** Green face for a pill or card (selected things and main actions). */
export function GreenFill({ radius }: { radius: number }) {
  return <View style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: V2.green }]} />
}

/** Two-way switch on a white pill. `tone="ink"` for Expense / Income, `"green"` for yes / no answers. */
export function PillSwitch<T extends string>({ value, options, onChange, tone = 'ink', label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; tone?: 'ink' | 'green'; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 2, padding: 4, borderRadius: 24, backgroundColor: V2.card }}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={{ flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, overflow: 'hidden', backgroundColor: on && tone === 'ink' ? V2.picked : 'transparent' }}
          >
            {on && tone === 'green' && <GreenFill radius={20} />}
            <Txt weight={on ? 'semibold' : 'medium'} size={14} color={on ? V2.onGreen : V2.muted} numberOfLines={1}>{o.label}</Txt>
          </Pressable>
        )
      })}
    </View>
  )
}

/** The bottom bar: an optional white Back and the green main action, pale green when it cannot be used yet. */
export function StepFooter({ onBack, onNext, nextLabel, disabled, busy }: { onBack?: () => void; onNext: () => void; nextLabel: string; disabled?: boolean; busy?: boolean }) {
  const off = disabled || busy
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {onBack && (
        <Pressable onPress={onBack} accessibilityRole="button" style={({ pressed }) => ({ height: 56, paddingHorizontal: 22, borderRadius: 28, backgroundColor: V2.card, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.98 : 1 }] })}>
          <Txt weight="semibold" size={17}>Back</Txt>
        </Pressable>
      )}
      <Pressable
        onPress={onNext}
        disabled={off}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!off, busy: !!busy }}
        style={({ pressed }) => ({ flex: 1, height: 56, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: disabled ? V2.disabled : V2.green, transform: [{ scale: pressed ? 0.98 : 1 }] })}
      >
        {!disabled && <GreenFill radius={28} />}
        <Txt weight="semibold" size={17} color={disabled ? V2.disabledText : V2.onGreen}>{busy ? 'Saving…' : nextLabel}</Txt>
      </Pressable>
    </View>
  )
}

/** A label over a field. */
export function Label({ children }: { children: string }) {
  return <Txt weight="semibold" size={14} style={{ marginBottom: 8 }}>{children}</Txt>
}

/** Section heading on the add screens. */
export function StepTitle({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44, marginBottom: 8 }}>
      <Txt weight="semibold" size={19} style={{ letterSpacing: -0.3, flexShrink: 1 }}>{children}</Txt>
      {right}
    </View>
  )
}

/** White V2 field, 56 tall, with a green ring while typing. */
export function Field({ style, ...props }: TextInputProps) {
  const [focus, setFocus] = useState(false)
  return (
    <TextInput
      placeholderTextColor={ink('#6F7A73')}
      {...props}
      onFocus={(e) => {
        setFocus(true)
        props.onFocus?.(e)
      }}
      onBlur={(e) => {
        setFocus(false)
        props.onBlur?.(e)
      }}
      style={[NO_OUTLINE, { height: 56, borderRadius: 18, paddingHorizontal: 18, backgroundColor: V2.card, fontFamily: FONT.medium, fontSize: 16, color: V2.ink, borderWidth: 2, borderColor: focus ? V2.green : 'transparent' }, style]}
    />
  )
}

/** How a date reads on the add screens: "Today, 20 Dec", or the full date when `long`. */
export function dateLabel(value: string, long?: boolean) {
  const d = parseISO(value)
  if (long) return format(d, 'd MMM yyyy')
  return isToday(d) ? `Today, ${format(d, 'd MMM')}` : isYesterday(d) ? `Yesterday, ${format(d, 'd MMM')}` : format(d, 'd MMM yyyy')
}

/**
 * The date box. In a browser the system date picker sits on top of it, invisible; on a phone `onOpen` shows the
 * list of recent days.
 */
export function DateBox({ value, onChange, onOpen, long }: { value: string; onChange: (v: string) => void; onOpen?: () => void; long?: boolean }) {
  const label = dateLabel(value, long)
  const face = (
    <View style={{ height: 56, borderRadius: 18, backgroundColor: V2.card, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Txt weight="medium" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Txt>
      <CalendarDays size={20} color={V2.muted} />
    </View>
  )
  if (Platform.OS === 'web') {
    return (
      <View>
        {face}
        <input
          type="date"
          value={value}
          max={format(new Date(), 'yyyy-MM-dd')}
          aria-label={`Date, ${label}`}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker?.()
            } catch {
              // The field opens its own picker where showPicker is not allowed.
            }
          }}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', border: 0 }}
        />
      </View>
    )
  }
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Date, ${label}`}>
      {face}
    </Pressable>
  )
}

const RULER_W = 350
const RULER_H = 62
const PER_TICK = 50
const TICK_PX = 10
const PER_PX = PER_TICK / TICK_PX
const SNAP = 10
const MAX = 10_000_000

/** What the drag needs to know, kept outside render so the gesture reads the newest values. */
class RulerState {
  start = 0
  value = 0
  scale = 1
  constructor(public onChange: (v: number) => void) {}
  sync(value: number, onChange: (v: number) => void, scale: number) {
    this.value = value
    this.onChange = onChange
    this.scale = scale
  }
}

/** The V2 ruler: drag sideways to set an amount; the green line in the middle marks it. */
export function Ruler({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [width, setWidth] = useState(RULER_W)
  // Held in state so the gesture handlers read the newest values (no refs during render).
  const [live] = useState(() => new RulerState(onChange))
  useEffect(() => {
    live.sync(value, onChange, RULER_W / width)
  }, [live, value, onChange, width])
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        live.start = live.value
      },
      onPanResponderMove: (_, g) => {
        const next = live.start - g.dx * live.scale * PER_PX
        live.onChange(Math.min(MAX, Math.max(0, Math.round(next / SNAP) * SNAP)))
      },
    }),
  )

  const half = (RULER_W / 2) * PER_PX
  const first = Math.max(0, Math.ceil((value - half) / PER_TICK) * PER_TICK)
  const ticks: number[] = []
  for (let x = first; x <= value + half; x += PER_TICK) ticks.push(x)
  const k = width / RULER_W

  return (
    <View
      {...pan.panHandlers}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Drag the scale to set the amount"
      accessibilityValue={{ min: 0, max: MAX, now: value, text: formatCurrency(value) }}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment') onChange(Math.min(MAX, value + 100))
        if (e.nativeEvent.actionName === 'decrement') onChange(Math.max(0, value - 100))
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      style={{ width: '100%', maxWidth: RULER_W, height: RULER_H * k, alignSelf: 'center', overflow: 'hidden', cursor: 'grab', touchAction: 'none', userSelect: 'none' } as never}
    >
      {ticks.map((x) => {
        const left = (RULER_W / 2 + (x - value) / PER_PX) * k
        const major = x % 500 === 0
        // Soft edges: ticks fade out towards both ends, over any background.
        const fade = Math.max(0, Math.min(1, (1 - Math.abs(x - value) / half) / 0.45))
        return (
          <View key={x} pointerEvents="none" style={{ position: 'absolute', left: left - 1, top: 0, opacity: fade }}>
            <View style={{ width: 2, height: (major ? 38 : 22) * k, marginTop: (major ? 0 : 10) * k, borderRadius: 1, backgroundColor: major ? fill('#9AA59F') : fill('#C3CDC7') }} />
            {major && (
              <Txt size={12} color={V2.muted} style={{ position: 'absolute', top: 44 * k, left: -30, width: 62, textAlign: 'center' }}>
                {x >= 1000 ? `${x / 1000}k` : String(x)}
              </Txt>
            )}
          </View>
        )
      })}
      <View pointerEvents="none" style={{ position: 'absolute', left: (RULER_W / 2) * k - 2, top: 0, width: 4, height: 38 * k, borderRadius: 2, backgroundColor: V2.green }} />
    </View>
  )
}
