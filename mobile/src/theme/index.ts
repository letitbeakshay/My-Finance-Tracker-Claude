import { useSyncExternalStore } from 'react'
import { Platform, useColorScheme } from 'react-native'

/**
 * Faithful Portion's colours, the same as the web app (src/index.css): black and white with a soft peach
 * and lavender glow, turned over for dark mode.
 */
const light = {
  scheme: 'light' as 'light' | 'dark',
  bg: '#f2f2f4',
  surface: '#ebebee',
  card: '#ffffff',
  cardEdge: 'rgba(255,255,255,0.95)',
  sheet: '#fbfbfc',
  border: '#e4e4e8',
  text: '#111113',
  secondary: '#5c5c66',
  tertiary: '#8b8b94',
  primary: '#141416',
  /** The colour of main actions (Next, Save, the + button): a black pill, white in dark mode. */
  action: '#141416',
  onPrimary: '#ffffff',
  accent: '#141416',
  accentSoft: '#e8e7f3',
  accentInk: '#141416',
  positive: '#2f8a5b',
  danger: '#cc4452',
  warning: '#b9741c',
  need: '#6d64c4',
  want: '#d9824f',
  savings: '#3a8f86',
  giving: '#b88a2e',
  needSoft: 'rgba(109,100,196,0.13)',
  wantSoft: 'rgba(217,130,79,0.14)',
  savingsSoft: 'rgba(58,143,134,0.13)',
  givingSoft: 'rgba(184,138,46,0.14)',
  /** Chart colours, the same as the web app's. */
  chart: ['#141416', '#8b80d8', '#eea47c', '#6d9bd1'] as string[],
  chartOther: '#dedee3',
  /** The peach and lavender dawn at the top of every page. */
  glowA: 'rgba(246,196,160,0.45)',
  glowB: 'rgba(200,190,245,0.5)',
  glowBottom: 'rgba(200,190,245,0.18)',
  shadow: '0px 14px 40px -22px rgba(20,20,30,0.22)',
}

const dark: typeof light = {
  scheme: 'dark',
  bg: '#0d0d0f',
  surface: '#1b1b1f',
  card: '#18181b',
  cardEdge: 'rgba(255,255,255,0.06)',
  sheet: '#161619',
  border: '#26262b',
  text: '#f2f2f4',
  secondary: '#b4b4bd',
  tertiary: '#85858f',
  primary: '#f2f2f4',
  action: '#f2f2f4',
  onPrimary: '#0d0d0f',
  accent: '#f2f2f4',
  accentSoft: 'rgba(180,170,255,0.14)',
  accentInk: '#f2f2f4',
  positive: '#6fca97',
  danger: '#f0707a',
  warning: '#e8a95a',
  need: '#aaa2f0',
  want: '#f0a77c',
  savings: '#62bdb3',
  giving: '#e0bb62',
  needSoft: 'rgba(170,162,240,0.16)',
  wantSoft: 'rgba(240,167,124,0.16)',
  savingsSoft: 'rgba(98,189,179,0.16)',
  givingSoft: 'rgba(224,187,98,0.16)',
  chart: ['#f2f2f4', '#aaa2f0', '#f0a77c', '#8fb6e6'],
  chartOther: '#34343a',
  glowA: 'rgba(238,164,124,0.1)',
  glowB: 'rgba(160,150,240,0.12)',
  glowBottom: 'rgba(160,150,240,0.08)',
  shadow: '0px 14px 40px -22px rgba(0,0,0,0.6)',
}

export type Theme = typeof light

/* The Sun / Moon switch, as on the web: overrides the system setting (remembered on the web). */
type Scheme = 'light' | 'dark'
const KEY = 'fp_theme'
let chosen: Scheme | null = (() => {
  if (Platform.OS !== 'web') return null
  try {
    const v = globalThis.localStorage?.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
})()
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export function setScheme(next: Scheme) {
  chosen = next
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, next)
  } catch {
    /* remembering is a convenience only */
  }
  listeners.forEach((fn) => fn())
}

export function useTheme(): Theme {
  const system = useColorScheme()
  const picked = useSyncExternalStore(subscribe, () => chosen, () => chosen)
  return (picked ?? system) === 'dark' ? dark : light
}

/** The near-black of hero cards and the credit-card graphic (a peach and lavender sheen is drawn over it). */
export const HERO_GRADIENT = ['#141416', '#141416', '#1c1c1f'] as const
export const HERO_GRADIENT_DARK = ['#1f1f23', '#1f1f23', '#26262b'] as const
/** The soft band behind every page's header, peach to lavender. */
export const BAND = { light: ['#f6dccb', '#ece4f3', '#dcd8f5'], dark: ['#2a221f', '#232129', '#201f2c'] } as const

/** Instrument Sans, loaded in the root layout. */
export const FONT = {
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
  /** DM Mono, for big totals (like a receipt). */
  mono: 'DMMono_500Medium',
} as const

/** Screens wider than this get the desktop layout (sidebar instead of the bottom tab bar). */
export const WIDE = 1024
export const RADIUS = { card: 28, sheet: 32, pill: 999 } as const
