// Theme-aware categorical steps (the colours are CSS variables, set per theme in index.css) from the validated reference palette (dataviz skill),
// ordered for maximum adjacent CVD separation. Cards are white on the paper theme.
export const CATEGORICAL_DARK = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
  'var(--chart-7)',
  'var(--chart-8)',
]

export const CHART_OTHER_COLOR = 'var(--chart-other)'
export const CHART_MUTED_TEXT = 'var(--color-tertiary)'
export const CHART_GRIDLINE = 'var(--color-border)'

/** The EvilCharts ring's colours, one flat colour per part, per theme. */
export const RING_FLAT = {
  light: ['#317352', '#5e7bc9', '#d18a4a', '#8a78d0'],
  dark: ['#4e9a74', '#8ba2de', '#e0a876', '#a99be0'],
  otherLight: '#cfd8d3',
  otherDark: '#3a443f',
} as const
