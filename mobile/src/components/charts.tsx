import { useState } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg'
import { formatCurrency, formatCurrencyCompact } from '@shared/lib/currency'
import { Txt } from '@/components/ui'
import { FONT, useTheme } from '@/theme'

/*
 * Charts drawn the EvilCharts way (the library the web app uses): bars that fade towards the base, a dashed
 * horizontal grid, no axis lines, quiet labels, and a small frosted label for the bar you tap.
 */

export interface BarSeries {
  key: string
  label: string
  /** Strong colour at the top of the bar, the colour it fades from. */
  color: string
}

export interface BarRow {
  label: string
  full: string
  values: Record<string, number>
}

/** Grouped bars with a fade, a dashed grid and an optional value axis. Tap a bar to see its amounts. */
export function Bars({ rows, series, height = 190, yAxis = false, radius = 6, initial }: { rows: BarRow[]; series: BarSeries[]; height?: number; yAxis?: boolean; radius?: number; initial?: number }) {
  const t = useTheme()
  const [W, setW] = useState(300)
  const [active, setActive] = useState<number | null>(initial ?? null)
  const axisW = yAxis ? 46 : 0
  const top = 30
  const bottom = 24
  const plotH = height - top - bottom
  const max = niceMax(Math.max(1, ...rows.flatMap((r) => series.map((s) => r.values[s.key] ?? 0))))
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const slot = (W - axisW) / Math.max(1, rows.length)
  const groupW = Math.min(slot * 0.62, series.length * 40)
  const gap = series.length > 1 ? 3 : 0
  const barW = (groupW - gap * (series.length - 1)) / series.length
  const focus = active
  const id = (k: string) => `bar-${k}`
  return (
    <View style={{ height }} onLayout={(e) => setW(Math.max(200, Math.round(e.nativeEvent.layout.width)))}>
      <Svg width={W} height={height}>
        <Defs>
          {series.map((s) => (
            <LinearGradient key={s.key} id={id(s.key)} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.2" stopColor={s.color} stopOpacity={1} />
              <Stop offset="1" stopColor={s.color} stopOpacity={0.12} />
            </LinearGradient>
          ))}
        </Defs>
        {ticks.map((f) => {
          const y = top + plotH * (1 - f)
          return (
            <G key={f}>
              <Line x1={axisW} x2={W} y1={y} y2={y} stroke={t.border} strokeDasharray="3 3" strokeWidth={1} />
              {yAxis && (
                <SvgText x={axisW - 8} y={y + 4} fontSize={11} fontFamily={FONT.regular} fill={t.tertiary} textAnchor="end">
                  {f === 0 ? '0' : formatCurrencyCompact(max * f).replace('.0k', 'k')}
                </SvgText>
              )}
            </G>
          )
        })}
        {rows.map((r, i) => {
          const x0 = axisW + slot * i + (slot - groupW) / 2
          const dim = focus !== null && focus !== i
          return (
            <G key={r.full + i} opacity={dim ? 0.45 : 1}>
              {series.map((s, k) => {
                const v = r.values[s.key] ?? 0
                const h = v > 0 ? Math.max(3, (v / max) * plotH) : 0
                return h > 0 ? <Rect key={s.key} x={x0 + k * (barW + gap)} y={top + plotH - h} width={barW} height={h} rx={Math.min(radius, barW / 2)} fill={`url(#${id(s.key)})`} /> : null
              })}
              <SvgText x={axisW + slot * i + slot / 2} y={height - 6} fontSize={12} fontFamily={focus === i ? FONT.semibold : FONT.medium} fill={focus === i ? t.text : t.tertiary} textAnchor="middle">
                {r.label}
              </SvgText>
            </G>
          )
        })}
      </Svg>
      {/* Tap targets, one per bar group */}
      <View style={{ position: 'absolute', left: axisW, top: 0, right: 0, bottom: 0, flexDirection: 'row' }}>
        {rows.map((r, i) => (
          <Pressable
            key={r.full + i}
            onPress={() => setActive(active === i ? null : i)}
            accessibilityRole="button"
            accessibilityLabel={`${r.full}: ${series.map((s) => `${s.label} ${formatCurrency(r.values[s.key] ?? 0)}`).join(', ')}`}
            style={{ flex: 1 }}
          />
        ))}
      </View>
      {focus !== null && rows[focus] && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: Math.min(Math.max(axisW + slot * focus + slot / 2 - 70, 0), W - 140),
            width: 140,
            alignItems: 'center',
          }}
        >
          <View style={{ borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: t.sheet, borderWidth: 1, borderColor: t.border, boxShadow: t.shadow }}>
            <Txt weight="medium" size={11} color={t.tertiary}>{rows[focus].full}</Txt>
            {series.map((s) => (
              <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: s.color }} />
                {series.length > 1 && <Txt size={11} color={t.secondary}>{s.label}</Txt>}
                <Txt weight="semibold" size={11.5} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(rows[focus].values[s.key] ?? 0)}</Txt>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  )
}

/** Rounds the top of the scale to a tidy number, so grid labels read 0, 15k, 30k, 45k, 60k. */
function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 6 ? 6 : n <= 8 ? 8 : 10
  return step * p
}

export interface RingSlice {
  key: string
  value: number
  /** Two colours: the sector fades diagonally from the first to the second. */
  colors: [string, string]
}

/** A ring of rounded, gradient sectors with small gaps (the EvilCharts pie with an inner radius). */
export function Ring({ slices, size = 148, thickness = 26 }: { slices: RingSlice[]; size?: number; thickness?: number }) {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1
  const cx = size / 2
  const R = size / 2 - 2
  const r = R - thickness
  const gapDeg = slices.length > 1 ? 6 : 0
  // Each sector starts where the ones before it end (from 12 o'clock, clockwise).
  const arcs = slices.map((s, i) => {
    const before = slices.slice(0, i).reduce((sum, x) => sum + x.value, 0)
    const from = -90 + (before / total) * 360
    const sweep = (s.value / total) * 360
    return { ...s, start: from + gapDeg / 2, end: from + Math.max(sweep - gapDeg / 2, gapDeg / 2 + 0.5) }
  })
  const pt = (rad: number, deg: number) => {
    const t = (deg * Math.PI) / 180
    return `${cx + rad * Math.cos(t)} ${cx + rad * Math.sin(t)}`
  }
  return (
    <Svg width={size} height={size}>
      <Defs>
        {arcs.map((s) => (
          <LinearGradient key={s.key} id={`ring-${s.key}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={s.colors[0]} />
            <Stop offset="1" stopColor={s.colors[1]} />
          </LinearGradient>
        ))}
      </Defs>
      {arcs.map((s) => {
        if (slices.length === 1) {
          return <Path key={s.key} d={`M ${cx} ${cx - R} A ${R} ${R} 0 1 1 ${cx - 0.01} ${cx - R} L ${cx - 0.01} ${cx - r} A ${r} ${r} 0 1 0 ${cx} ${cx - r} Z`} fill={`url(#ring-${s.key})`} />
        }
        const large = s.end - s.start > 180 ? 1 : 0
        // The stroke in the same fill, with round joins, softens the corners the way cornerRadius does on the web.
        return (
          <Path
            key={s.key}
            d={`M ${pt(R - 2, s.start)} A ${R - 2} ${R - 2} 0 ${large} 1 ${pt(R - 2, s.end)} L ${pt(r + 2, s.end)} A ${r + 2} ${r + 2} 0 ${large} 0 ${pt(r + 2, s.start)} Z`}
            fill={`url(#ring-${s.key})`}
            stroke={`url(#ring-${s.key})`}
            strokeWidth={4}
            strokeLinejoin="round"
          />
        )
      })}
    </Svg>
  )
}

/** The same two-stop colours as the web app's charts, per theme. */
export const CHART_GRADIENTS = {
  light: [
    ['#141416', '#4a4a52'],
    ['#7d72cf', '#b8b0ee'],
    ['#e08d5f', '#f4c2a3'],
    ['#4f7fb8', '#8fb6e6'],
  ] as [string, string][],
  dark: [
    ['#dcdce0', '#ffffff'],
    ['#8f85e0', '#c4bdf6'],
    ['#e59a6e', '#f6c4a6'],
    ['#6f9ad0', '#a9c8ee'],
  ] as [string, string][],
  otherLight: ['#cfcfd5', '#e6e6ea'] as [string, string],
  otherDark: ['#2c2c31', '#3d3d44'] as [string, string],
}
