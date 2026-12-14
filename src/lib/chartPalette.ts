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

/**
 * Two-stop gradients for the EvilCharts charts (category ring, bars): the same hues as --chart-1..4 and
 * --chart-other, each fading to a lighter step, per theme.
 */
export const CHART_GRADIENTS = {
  light: [
    ['#141416', '#4a4a52'],
    ['#7d72cf', '#b8b0ee'],
    ['#e08d5f', '#f4c2a3'],
    ['#4f7fb8', '#8fb6e6'],
  ],
  dark: [
    ['#dcdce0', '#ffffff'],
    ['#8f85e0', '#c4bdf6'],
    ['#e59a6e', '#f6c4a6'],
    ['#6f9ad0', '#a9c8ee'],
  ],
  otherLight: ['#cfcfd5', '#e6e6ea'],
  otherDark: ['#2c2c31', '#3d3d44'],
} as const
