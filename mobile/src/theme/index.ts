import { useColorScheme } from 'react-native'

/**
 * Faithful Portion's colours, the same as the web app (src/index.css): sage and forest green on a soft
 * paper white, turned over for dark mode.
 */
const light = {
  scheme: 'light' as 'light' | 'dark',
  bg: '#f3f6f1',
  surface: '#ecf1e9',
  card: 'rgba(255,255,255,0.86)',
  cardEdge: 'rgba(255,255,255,0.95)',
  sheet: '#fbfdf9',
  border: '#e1e8dd',
  text: '#18201a',
  secondary: '#536058',
  tertiary: '#75827a',
  primary: '#1d3b26',
  onPrimary: '#ffffff',
  accent: '#5f8f5f',
  accentSoft: '#e3eddd',
  accentInk: '#3b6a42',
  positive: '#3b8a4d',
  danger: '#c04b3b',
  warning: '#b3721a',
  need: '#4b6f95',
  want: '#bf6f3a',
  savings: '#2e8e89',
  giving: '#b58b2a',
  glowA: 'rgba(140,200,120,0.32)',
  glowB: 'rgba(190,225,150,0.34)',
  glowBottom: 'rgba(95,143,95,0.18)',
  shadow: '0px 14px 40px -22px rgba(31,70,40,0.28)',
}

const dark: typeof light = {
  scheme: 'dark',
  bg: '#0f1410',
  surface: '#1d251e',
  card: 'rgba(28,37,29,0.88)',
  cardEdge: 'rgba(255,255,255,0.06)',
  sheet: '#171e18',
  border: '#263027',
  text: '#e9f0e7',
  secondary: '#b3bfb5',
  tertiary: '#87958b',
  primary: '#eef4ea',
  onPrimary: '#0f1410',
  accent: '#8fbf86',
  accentSoft: 'rgba(143,191,134,0.16)',
  accentInk: '#a8d39f',
  positive: '#86c78a',
  danger: '#ea7968',
  warning: '#e3a64d',
  need: '#86a9d1',
  want: '#e5955f',
  savings: '#5fbab4',
  giving: '#dcb955',
  glowA: 'rgba(110,170,100,0.14)',
  glowB: 'rgba(150,200,120,0.1)',
  glowBottom: 'rgba(110,170,100,0.1)',
  shadow: '0px 14px 40px -22px rgba(0,0,0,0.6)',
}

export type Theme = typeof light

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light
}

/** The brand gradient (main buttons, active bars, avatar). */
export const GREEN_GRADIENT = ['#3f7a4a', '#5f9a5c', '#8cbf6e'] as const
/** The misty green of hero cards and the credit-card graphic. */
export const HERO_GRADIENT = ['#24603a', '#4f8a55', '#8ab87a'] as const

/** Instrument Sans, loaded in the root layout. */
export const FONT = {
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
} as const

/** Screens wider than this get the desktop layout (sidebar instead of the bottom tab bar). */
export const WIDE = 1024
export const RADIUS = { card: 28, sheet: 32, pill: 999 } as const
