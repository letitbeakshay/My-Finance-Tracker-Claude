import { useState } from 'react'
import clsx from 'clsx'
import { motion } from 'framer-motion'
import { formatCurrency } from '../../lib/currency'

export interface StripeBar {
  label: string
  value: number
}

/**
 * Bars drawn as fine diagonal stripes, with one bar picked out in solid black and its amount in a small
 * label above it. Tap a bar to pick it. Starts on `initial` (usually today or this month).
 */
export function StripeBars({ bars, initial, height = 150, className }: { bars: StripeBar[]; initial?: number; height?: number; className?: string }) {
  const [picked, setPicked] = useState(initial ?? bars.length - 1)
  const max = Math.max(...bars.map((b) => b.value), 1)
  return (
    <div className={clsx('flex items-end gap-2', className)} style={{ height: height + 28 }} role="group" aria-label="Spending by period">
      {bars.map((b, i) => {
        const on = i === picked
        const h = Math.max(b.value > 0 ? 10 : 6, (b.value / max) * height)
        return (
          <button
            key={i}
            type="button"
            onClick={() => setPicked(i)}
            aria-pressed={on}
            aria-label={`${b.label}: ${formatCurrency(b.value)}`}
            className="relative flex-1 flex flex-col items-center justify-end h-full min-w-0"
          >
            {on && (
              <motion.span
                layoutId="stripe-tip"
                className="absolute z-10 px-2 py-1 rounded-lg bg-primary text-on-primary text-[11px] font-medium whitespace-nowrap tabular-nums"
                style={{ bottom: h + 28 }}
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              >
                {formatCurrency(Math.round(b.value))}
              </motion.span>
            )}
            <motion.span
              initial={{ height: 0 }}
              animate={{ height: h }}
              transition={{ duration: 0.5, delay: i * 0.03, ease: [0.22, 1, 0.36, 1] }}
              className={clsx('w-full max-w-[38px] rounded-[10px]', on ? 'bg-primary' : 'fp-hatch')}
            />
            <span className={clsx('mt-2 text-[12px] h-[18px] leading-[18px]', on ? 'text-white font-semibold' : 'text-tertiary')}>{b.label}</span>
          </button>
        )
      })}
    </div>
  )
}
