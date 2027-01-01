/**
 * The dark version of every colour the screens use, in one place for the web app and the phone app.
 * A screen asks for its light colour by what it is for: `ink` for words and icons, `fill` for backgrounds, lines and
 * bars. A colour that is not in the list (white words on green, chart colours) is the same in light and dark.
 *
 * Web: the answer is a CSS variable with the light colour as its fallback, so changing the theme repaints at once.
 * Phone app: the answer is the colour itself, so the app calls setToneMode and draws the screens again.
 */
export const FILL_DARK: Record<string, string> = {
  '#1f2d27': '#e8eeea',
  '#1f2d28': '#46554d',
  '#317352': '#37805c',
  '#5b655f': '#8d9a93',
  '#9aa59f': '#7f8c85',
  '#a9b4ae': '#5b6b62',
  '#aebbb3': '#55655c',
  '#bfd8cb': '#36513f',
  '#c3cdc7': '#46554d',
  '#c5d1ca': '#46554d',
  '#c9d3cd': '#46554d',
  '#cad6cf': '#3d4b44',
  '#cbded3': '#36513f',
  '#cde6d7': '#27372e',
  '#cfd8d3': '#28372e',
  '#d6e2da': '#2b3731',
  '#dce5e0': '#303c36',
  '#dce8e1': '#2b3a32',
  '#dcece2': '#21392d',
  '#dde7e1': '#303c36',
  '#e0f0e6': '#1e3328',
  '#e1f0e7': '#1e3328',
  '#e2e8e4': '#303c36',
  '#e3e9fa': '#1f2740',
  '#e3efe8': '#22392d',
  '#e6e1f7': '#28223d',
  '#e6ecfb': '#1e2840',
  '#e6f2eb': '#22392d',
  '#e8edfa': '#20283e',
  '#e9e5f8': '#27223d',
  '#e9e6f7': '#27233b',
  '#ebd9b4': '#5c4a28',
  '#ebdcb4': '#3d3522',
  '#edf0ec': '#2a3530',
  '#edf0ee': '#232d28',
  '#edf3ef': '#25312b',
  '#eef0ee': '#232d28',
  '#eef2ef': '#232d28',
  '#f1e5c8': '#3d3521',
  '#f3d3ca': '#3e2720',
  '#f3dce1': '#3b2429',
  '#f3f4f1': '#121816',
  '#f5ebd3': '#3e3520',
  '#f5ecd8': '#3d3421',
  '#f5eedd': '#3c3522',
  '#f6e1e5': '#3c2227',
  '#f6e4e0': '#3c2722',
  '#f6e6e9': '#3a2428',
  '#f6eed9': '#3e3621',
  '#f7e0db': '#3e2620',
  '#f7e7ea': '#3b2328',
  '#f7ebd3': '#40351f',
  '#f8e5d8': '#402c1f',
  '#f8eadb': '#3f301f',
  '#f9e6e0': '#3f271f',
  '#fae8e3': '#40261f',
  '#faecdd': '#41301e',
  '#fbeedc': '#41321d',
  '#ffffff': '#1b2420',
}

export const INK_DARK: Record<string, string> = {
  '#1f2d27': '#e8eeea',
  '#275542': '#a5d8bd',
  '#2b6748': '#83c9a3',
  '#317352': '#83c9a3',
  '#3a4741': '#cfd8d3',
  '#3f5bb0': '#a2b2e2',
  '#4263b5': '#a2b4e1',
  '#4a63b8': '#a4b2e0',
  '#5b655f': '#a9b5ae',
  '#5e4fb0': '#b0a7dc',
  '#66706a': '#95a29b',
  '#6a55b8': '#b2a6de',
  '#6f7a73': '#95a29b',
  '#76817b': '#6c7972',
  '#7a847e': '#8d9a93',
  '#7e8a83': '#7f8c85',
  '#875711': '#e2b566',
  '#8a4b12': '#f0c094',
  '#8a5a14': '#e2b566',
  '#8a6414': '#dcb566',
  '#8a6a1f': '#ecd398',
  '#8a948e': '#8d9a93',
  '#9a5018': '#f0bb94',
  '#9aa59f': '#7f8c85',
  '#a3445a': '#dea6b3',
  '#a65a2a': '#e9b99a',
  '#a85f1e': '#f0bf94',
  '#b14a64': '#dea6b4',
  '#b9432f': '#f2978a',
}

let mode: 'css' | 'light' | 'dark' = 'css'
export function setToneMode(next: 'light' | 'dark') {
  mode = next
}

function tone(hex: string, table: Record<string, string>, prefix: 'i' | 'f') {
  let key = hex.toLowerCase()
  if (key === '#fff') key = '#ffffff'
  const dark = table[key]
  if (!dark || mode === 'light') return hex
  return mode === 'dark' ? dark : `var(--${prefix}-${key.slice(1)}, ${hex})`
}

/** A colour for words and icons. */
export const ink = (hex: string) => tone(hex, INK_DARK, 'i')
/** A colour for backgrounds, lines and bars. */
export const fill = (hex: string) => tone(hex, FILL_DARK, 'f')

const INKS = new Set(['ink', 'text'])
/** A set of colours that is worked out each time it is read, so a list kept outside a screen follows the theme. `ink` and `text` are inks, the rest are fills. */
export function tones<T extends Record<string, string>>(set: T): { readonly [K in keyof T]: string } {
  const out = {} as { [K in keyof T]: string }
  for (const k of Object.keys(set) as (keyof T & string)[]) {
    Object.defineProperty(out, k, { enumerable: true, get: () => (INKS.has(k) ? ink(set[k]) : fill(set[k])) })
  }
  return out
}

/** The CSS variables for dark, put on the page by theme.ts. */
export const darkCss = () =>
  `:root[data-theme='dark']{${[...Object.entries(INK_DARK).map(([k, v]) => `--i-${k.slice(1)}:${v}`), ...Object.entries(FILL_DARK).map(([k, v]) => `--f-${k.slice(1)}:${v}`)].join(';')}}`
