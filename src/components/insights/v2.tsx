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
      {p > 0 && <span className="rounded-[4px] min-w-[8px] shrink-0" style={{ width: `${p}%`, background: color }} />}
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

/** The dark green card at the top of a section. */
export const DARK_BG = 'radial-gradient(90% 120% at 100% 0%, rgba(120,200,156,0.38) 0%, rgba(120,200,156,0) 70%), linear-gradient(160deg, #2D6B4D 0%, #1F4837 100%)'
/** The deeper green card with a soft light in the corner (Income and Expenses). */
export const DEEP_BG = 'linear-gradient(150deg, #3A7D5C 0%, #275542 55%, #1B3F30 100%)'
export const PALE = '#C4DCD0'
/** Status colours for a bar: on track, close to the limit, over it. */
export const STATUS = { ok: { bar: GREEN, text: MUTED }, warning: { bar: '#D09A3E', text: '#875711' }, over: { bar: '#B9432F', text: '#B9432F' } } as const

export function DarkCard({ children, gap = 10, deep = false }: { children: ReactNode; gap?: number; deep?: boolean }) {
  return (
    <section className="relative overflow-hidden rounded-[28px] px-5 py-[22px] flex flex-col" style={{ background: deep ? DEEP_BG : DARK_BG, gap }}>
      {deep && <span aria-hidden className="absolute -top-20 -right-[60px] w-[220px] h-[220px] rounded-full" style={{ background: 'radial-gradient(circle, rgba(170,225,195,0.32) 0%, rgba(170,225,195,0) 70%)' }} />}
      {children}
    </section>
  )
}

/** The big white bar on a dark card: the share in white with its percent, the rest see-through. */
export function HeroBar({ pct, label }: { pct: number; label: string }) {
  const p = Math.max(0, Math.min(100, pct))
  return (
    <div role="img" aria-label={label} className="relative flex gap-1 w-full h-11 my-[2px]">
      <span className="flex items-center justify-end box-border min-w-11 rounded-[14px] bg-[#fff]" style={{ width: `${p}%` }}>
        <span className="text-[15px] font-semibold text-[#275542] pr-3.5 tabular-nums">{Math.round(pct)}%</span>
      </span>
      {p < 100 && <span className="flex-1 min-w-0 rounded-[14px] bg-[rgba(255,255,255,0.2)]" />}
    </div>
  )
}

/** A thin bar with a goal mark across it. */
export function GoalBar({ pct, goal, label, height = 8 }: { pct: number; goal?: number; label: string; height?: number }) {
  const p = Math.max(0, Math.min(100, pct))
  return (
    <div role="img" aria-label={label} className="relative flex gap-[3px] w-full my-[5px]" style={{ height }}>
      {p > 0 && <span className="shrink-0" style={{ width: `${p}%`, minWidth: height, borderRadius: height / 2, background: GREEN }} />}
      {p < 100 && <span className="flex-1 min-w-0 bg-[#DDE7E1]" style={{ borderRadius: height / 2 }} />}
      {goal !== undefined && <span aria-hidden className="absolute -top-1 w-[3px] h-4 rounded-[2px]" style={{ left: `calc(${Math.min(100, goal)}% - 1.5px)`, background: GREEN, boxShadow: '0 0 0 2px #fff' }} />}
    </div>
  )
}

/** The main green button (or the pale or white one). */
export function Btn({ children, onClick, tone = 'green', size = 'md', className, disabled, label }: { children: ReactNode; onClick?: () => void; tone?: 'green' | 'pale' | 'white'; size?: 'md' | 'lg'; className?: string; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={clsx('flex items-center justify-center gap-2 font-semibold tracking-[-0.01em] whitespace-nowrap shrink-0 disabled:opacity-60 active:scale-[0.98] transition-transform duration-[var(--duration-quick)]', size === 'lg' ? 'h-[50px] px-[22px] rounded-[25px] text-[16px]' : 'h-11 px-4 rounded-[22px] text-[14px]', className)}
      style={
        tone === 'green'
          ? { background: GRADIENT, color: '#fff', boxShadow: 'inset 0 1px 0 rgba(214,245,190,0.55), inset 0 0 0 1px rgba(255,255,255,0.10), 0 4px 12px rgba(39,85,66,0.20)' }
          : { background: tone === 'pale' ? '#EDF3EF' : '#fff', color: INK }
      }
    >
      {children}
    </button>
  )
}

/** A heading with a line under it and an optional button on the right. */
export function Head({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col gap-[2px] min-w-0">
        <h2 className={H2}>{title}</h2>
        {sub && <p className="text-[14px] text-[#5B655F]">{sub}</p>}
      </div>
      {action}
    </div>
  )
}
