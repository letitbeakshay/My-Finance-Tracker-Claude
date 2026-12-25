import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'

/**
 * Faithful Portion's V2 colours, the same as the web app (src/index.css): a pale sage ground with a mint glow,
 * white cards, and green for anything you can act on. Light only.
 */
const light = {
  scheme: 'light' as 'light' | 'dark',
  bg: '#F3F4F1',
  surface: '#EDF0EE',
  card: '#FFFFFF',
  cardEdge: '#E2E8E4',
  sheet: '#FFFFFF',
  border: '#E2E8E4',
  text: '#1F2D27',
  secondary: '#5B655F',
  tertiary: '#6F7A73',
  primary: '#317352',
  /** The colour of main actions (Next, Save, the + button). */
  action: '#317352',
  onPrimary: '#FFFFFF',
  accent: '#317352',
  accentSoft: '#DCECE2',
  accentInk: '#317352',
  positive: '#317352',
  danger: '#B9432F',
  warning: '#8A6414',
  need: '#4263B5',
  want: '#9A5018',
  savings: '#317352',
  giving: '#5E4FB0',
  needSoft: '#E8EDFA',
  wantSoft: '#F8EADB',
  savingsSoft: '#E3EFE8',
  givingSoft: '#E9E6F7',
  /** Chart colours, the same as the web app's. */
  chart: ['#317352', '#5E7BC9', '#D18A4A', '#8A78D0'] as string[],
  chartOther: '#E2E8E4',
  /** The mint glow at the top of every page. */
  glowA: '#CFEFDD',
  glowB: 'rgba(214,240,225,0.65)',
  glowBottom: 'rgba(243,244,241,0)',
  shadow: '0px 1px 3px rgba(31,45,39,0.05)',
}

/** V2 is light only; the dark set is the same colours so older code that asks for it still looks right. */
const dark: typeof light = light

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
  // Still subscribed so a stored choice cannot crash anything, but V2 always draws the light theme.
  useSyncExternalStore(subscribe, () => chosen, () => chosen)
  return light
}

/** Kept for old call sites; there is only one theme now. */
export const darkTheme = dark

/** The green panel behind headline cards (a soft light is drawn over its top right corner). */
export const HERO_GRADIENT = ['#3B8A62', '#275542', '#1B3E30'] as const
export const HERO_GRADIENT_DARK = HERO_GRADIENT
/** The green of main buttons, top to bottom. */
export const ACTION_GRADIENT = ['#3D8A60', '#2B6748'] as const
/** The mint glow behind every page's header, top to bottom. */
export const BAND = { light: ['#CFEFDD', 'rgba(214,240,225,0.65)', 'rgba(243,244,241,0)'], dark: ['#CFEFDD', 'rgba(214,240,225,0.65)', 'rgba(243,244,241,0)'] } as const

/** Geist, loaded in the root layout. Big totals use the semibold with even-width digits. */
export const FONT = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  bold: 'Geist_700Bold',
  mono: 'Geist_600SemiBold',
} as const

/** Screens wider than this get the desktop layout (sidebar instead of the bottom tab bar). */
export const WIDE = 1024
export const RADIUS = { card: 22, hero: 28, sheet: 32, pill: 999 } as const
