import { useSyncExternalStore } from 'react'
import { onLook, readLook, type Look } from '@shared/lib/look'
import { setToneMode } from '@shared/lib/tones'

/**
 * Faithful Portion's V2 colours, the same as the web app (src/index.css): a pale sage ground with a mint glow,
 * white cards, and green for anything you can act on.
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
  /** On a disc of a kind's colour: those are light after dark. */
  onType: '#FFFFFF',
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

/** The same theme after dark: a deep green-grey ground, lighter cards on it, and brighter inks (also in src/index.css). */
const dark: typeof light = {
  ...light,
  scheme: 'dark',
  bg: '#121816',
  surface: '#232D28',
  card: '#1B2420',
  cardEdge: '#303C36',
  sheet: '#1B2420',
  border: '#303C36',
  text: '#E8EEEA',
  secondary: '#A9B5AE',
  tertiary: '#95A29B',
  primary: '#37805C',
  onType: '#121816',
  action: '#37805C',
  accent: '#37805C',
  accentSoft: '#21392D',
  accentInk: '#83C9A3',
  positive: '#83C9A3',
  danger: '#F2978A',
  warning: '#DCB566',
  need: '#A2B4E1',
  want: '#F0BB94',
  savings: '#83C9A3',
  giving: '#B0A7DC',
  needSoft: '#20283E',
  wantSoft: '#3F301F',
  savingsSoft: '#22392D',
  givingSoft: '#27233B',
  chart: ['#4E9A74', '#8BA2DE', '#E0A876', '#A99BE0'],
  chartOther: '#3A443F',
  shadow: '0px 1px 3px rgba(0,0,0,0.25)',
}

export type Theme = typeof light

const listeners = new Set<() => void>()
let scheme: Look = readLook()
setToneMode(scheme)
onLook((next) => {
  scheme = next
  setToneMode(next)
  listeners.forEach((fn) => fn())
})
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** The colours to draw with: Light or Dark, as picked in Settings (src/lib/look.ts). */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => scheme, () => scheme) === 'dark' ? dark : light
}

/** The green panel behind headline cards. Colours are flat throughout: no gradients or glows. */
export const HERO = '#275542'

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
