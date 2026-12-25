import clsx from 'clsx'
import { Check, X } from 'lucide-react'
import { VERSES } from '../../lib/scripture'
import { formatCurrency } from '../../lib/currency'

interface PleasesGodPickerProps {
  /** undefined / null = not answered yet */
  value: boolean | null | undefined
  onChange: (value: boolean) => void
  /** Hide the verse (used where space is tight). */
  compact?: boolean
  /** The amount being added, so the question can name it. */
  amount?: number
}

/** "Was this necessary?": answered with every expense, on the category screen. The answer is a green pill. */
export function PleasesGodPicker({ value, onChange, compact, amount }: PleasesGodPickerProps) {
  const pill = (on: boolean) =>
    clsx(
      'flex-1 h-[54px] rounded-[27px] flex items-center justify-center gap-2 text-[16px] font-semibold transition-colors active:scale-[0.98]',
      on ? 'fp-gradient' : 'bg-[#fff] text-white',
    )
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-[19px] font-semibold text-white leading-tight tracking-[-0.015em]">
        {amount ? `Was this ${formatCurrency(amount)} necessary?` : 'Was this necessary?'}
      </h2>
      <div className="flex gap-2.5">
        <button type="button" onClick={() => onChange(true)} aria-pressed={value === true} className={pill(value === true)}>
          <Check size={18} strokeWidth={2.4} /> Yes
        </button>
        <button type="button" onClick={() => onChange(false)} aria-pressed={value === false} className={pill(value === false)}>
          <X size={18} strokeWidth={2.4} /> No
        </button>
      </div>
      {!compact && (
        <p className="text-secondary text-[13px] leading-snug">
          “{VERSES.glory.text}” {VERSES.glory.ref}
        </p>
      )}
    </div>
  )
}
