/**
 * Small pieces of the V2 Analytics boards (canvas: New: Analytics, charts), shared by its three pages.
 * Colours are written out because in this app's Tailwind `text-white` means ink.
 */
import type { ReactNode } from 'react'
import clsx from 'clsx'
import { KIND_COLOR, categoryKind, type KindSource } from '../../lib/kinds'
import { CategoryIcon } from '../ui/CategoryIcon'
import type { Category } from '../../types'

export const INK = '#1F2D27'
export const MUTED = '#5B655F'
export const GREEN = '#317352'
export const GRADIENT = 'linear-gradient(180deg, #3D8A60 0%, #2B6748 100%)'
/** Needs, wants, savings and giving in the charts. */
export const TYPE_COLOR = { need: '#5F7CC6', want: '#CF8B4E', savings: '#317352', giving: '#8274CC' } as const
/** The ring's five largest parts, then everything else. */
export const RING_COLORS = ['#5F7CC6', '#317352', '#8274CC', '#B8647A', '#D9A850']
export const RING_OTHER = '#C5D1CA'

export const CARD = 'bg-[#fff] rounded-[22px] p-[18px] shadow-[0_1px_3px_rgba(31,45,39,0.05)] flex flex-col'
export const H2 = 'text-[19px] font-semibold leading-[1.25] tracking-[-0.015em] text-[#1F2D27]'

export function Card({ children, className, gap = 16, style }: { children: ReactNode; className?: string; gap?: number; style?: React.CSSProperties }) {
  return (
    <section className={clsx(CARD, className)} style={{ gap, ...style }}>
      {children}
    </section>
  )
}

/** A pill switch: the chosen option green, on a white (or pale green) track. */
export function Seg<T extends string>({ value, options, onChange, label, track = 'white', tall = false, className }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string; track?: 'white' | 'mint'; tall?: boolean; className?: string }) {
  return (
    <div role="tablist" aria-label={label} className={clsx('flex gap-[2px] p-1', tall ? 'rounded-[26px]' : 'rounded-[24px]', className)} style={{ background: track === 'white' ? '#fff' : '#EDF3EF' }}>
      {options.map(([v, text]) => {
        const on = v === value
        return (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(v)}
            className={clsx('flex-1 flex items-center justify-center px-2.5 text-[14px] whitespace-nowrap transition-colors duration-[var(--duration-fast)]', tall ? 'h-11 rounded-[22px]' : 'h-10 rounded-[20px]', on ? 'font-semibold text-[#fff]' : 'font-medium text-[#5B655F]')}
            style={{ background: on ? GRADIENT : 'transparent' }}
          >
            {text}
          </button>
        )
      })}
    </div>
  )
}

/** A bar cut into rounded pieces, one per part, with even gaps. */
export function PieceBar({ parts, height, radius, label }: { parts: { value: number; color: string }[]; height: number; radius: number; label: string }) {
  const shown = parts.filter((p) => p.value > 0)
  return (
    <div role="img" aria-label={label} className="flex gap-1 w-full" style={{ height }}>
      {shown.map((p, i) => (
        <span key={i} className="min-w-0" style={{ flex: `${p.value} 1 0`, borderRadius: radius, background: p.color }} />
      ))}
      {shown.length === 0 && <span className="flex-1" style={{ borderRadius: radius, background: '#DDE7E1' }} />}
    </div>
  )
}

/** A thin bar: the share in green, the rest pale, with a small gap between. */
export function ShareBar({ pct, label, color = GREEN }: { pct: number; label: string; color?: string }) {
  const p = Math.max(0, Math.min(100, pct))
  return (
    <div role="img" aria-label={label} className="flex gap-[3px] w-full h-2 my-[5px]">
      <span className="rounded-[4px] min-w-[8px] shrink-0" style={{ width: `${p}%`, background: color }} />
      {p < 100 && <span className="flex-1 min-w-0 rounded-[4px] bg-[#DDE7E1]" />}
    </div>
  )
}

/** A legend row: a small square, the name, its share and the amount. */
export function LegendRow({ color, name, pct, amount }: { color: string; name: string; pct?: string; amount: string }) {
  return (
    <div className="flex items-center justify-between gap-3 min-h-8">
      <span className="w-3 h-3 rounded-[4px] shrink-0" style={{ background: color }} />
      <span className="flex-1 min-w-0 truncate text-[15px] font-medium text-[#1F2D27]">{name}</span>
      {pct !== undefined && <span className="w-11 text-right text-[14px] text-[#5B655F] tabular-nums">{pct}</span>}
      <span className="min-w-[76px] text-right text-[15px] font-semibold text-[#1F2D27] tabular-nums">{amount}</span>
    </div>
  )
}

/** A category's icon on a disc in its kind's colours. */
export function KindDisc({ category, byId, size = 42 }: { category?: Category; byId: Map<string, KindSource>; size?: number }) {
  const k = KIND_COLOR[categoryKind(category, byId)]
  return (
    <span className="flex items-center justify-center rounded-full shrink-0" style={{ width: size, height: size, background: k.tint, color: k.ink }}>
      {category ? <CategoryIcon category={category} size={19} /> : null}
    </span>
  )
}

/** A list row: a disc, a name with a line under it, and the amount (with a line under it). */
export function ListRow({ icon, name, sub, amount, amountSub, onClick }: { icon: ReactNode; name: string; sub?: string; amount: string; amountSub?: string; onClick?: () => void }) {
  const body = (
    <>
      {icon}
      <span className="flex flex-col gap-[1px] flex-1 min-w-0 text-left">
        <span className="text-[15px] font-[550] text-[#1F2D27] truncate">{name}</span>
        {sub && <span className="text-[13px] text-[#5B655F] truncate">{sub}</span>}
      </span>
      <span className="flex flex-col gap-[1px] shrink-0 text-right">
        <span className="text-[15px] font-semibold text-[#1F2D27] tabular-nums whitespace-nowrap">{amount}</span>
        {amountSub && <span className="text-[13px] text-[#5B655F] whitespace-nowrap">{amountSub}</span>}
      </span>
    </>
  )
  const cls = 'w-full flex items-center gap-3 min-h-[60px]'
  return onClick ? (
    <button type="button" onClick={onClick} className={clsx(cls, 'active:opacity-80 transition-opacity')}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}
