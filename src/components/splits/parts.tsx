import type { ReactNode } from 'react'
import clsx from 'clsx'
import { Check } from 'lucide-react'
import { GREEN, INK, MUTED } from '../insights/v2'
import { avatarColors } from '../../lib/splitLook'
import { fill, tones } from '../../lib/tones'

export function Avatar({ name, me, size = 42, grey }: { name: string; me?: boolean; size?: number; grey?: boolean }) {
  const c = grey ? tones({ bg: '#EEF0EE', ink: '#5B655F' }) : avatarColors(name, me)
  return (
    <span
      aria-hidden
      className="flex items-center justify-center rounded-full shrink-0 font-semibold"
      style={{ width: size, height: size, background: c.bg, color: c.ink, fontSize: Math.round(size * 0.4) }}
    >
      {(me ? 'Y' : name.trim()[0] ?? '?').toUpperCase()}
    </span>
  )
}

export type PillTone = 'green' | 'amber' | 'red' | 'blue' | 'grey'
const PILL: Record<PillTone, { bg: string; ink: string }> = {
  green: tones({ bg: '#E3EFE8', ink: '#2B6748' }),
  amber: tones({ bg: '#F7EBD3', ink: '#875711' }),
  red: tones({ bg: '#F7E0DB', ink: '#B9432F' }),
  blue: tones({ bg: '#E3E9FA', ink: '#3F5BB0' }),
  grey: tones({ bg: '#EEF0EE', ink: '#5B655F' }),
}

export function Pill({ tone, children }: { tone: PillTone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center h-6 px-2.5 rounded-[12px] text-[12px] font-semibold whitespace-nowrap" style={{ background: PILL[tone].bg, color: PILL[tone].ink }}>
      {children}
    </span>
  )
}

/** A round tick box: filled green when on. */
export function Tick({ on, label, onClick }: { on: boolean; label: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className="w-11 h-11 -m-2 flex items-center justify-center shrink-0"
    >
      <span
        className={clsx('w-6 h-6 rounded-[7px] flex items-center justify-center transition-colors duration-[var(--duration-quick)]', !on && 'border-[1.5px]')}
        style={on ? { background: GREEN } : { borderColor: fill('#C9D3CD'), background: fill('#fff') }}
      >
        {on && <Check size={15} strokeWidth={2.6} color="#fff" />}
      </span>
    </button>
  )
}

/** A round pick circle (Add people). */
export function PickCircle({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={clsx('w-6 h-6 rounded-full flex items-center justify-center shrink-0', !on && 'border-[1.5px]')}
      style={on ? { background: GREEN } : { borderColor: fill('#A9B4AE') }}
    >
      {on && <Check size={14} strokeWidth={2.6} color="#fff" />}
    </span>
  )
}

/** A white card tinted towards blue at the bottom ("Says they paid"). */
export const BLUE_TINT = fill('#E6ECFB')
export const MINT_TINT = fill('#E1F0E7')

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <span className="flex flex-col items-center lg:items-start leading-tight">
      <span className="text-[17px] lg:text-[22px] font-semibold truncate max-w-full" style={{ color: INK }}>{title}</span>
      {sub && <span className="text-[13px] font-normal truncate max-w-full" style={{ color: MUTED }}>{sub}</span>}
    </span>
  )
}
