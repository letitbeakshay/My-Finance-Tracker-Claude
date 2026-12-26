import type { ReactNode } from 'react'
import { CalendarDays, X } from 'lucide-react'
import { format, isToday, isYesterday, parseISO } from 'date-fns'
import clsx from 'clsx'

/**
 * The page glows for the add screens: peach while adding an expense, mint for income. The ground is drawn as a
 * layer over a background colour of the glow's own tint: iPhone Safari (iOS 26) paints the strip above the page
 * with a pinned panel's background colour, so that strip matches the glow instead of showing off-white.
 */
export const GLOW = {
  peach: 'radial-gradient(120% 300px at 50% -40px, #F6D3CB 0%, rgba(247,220,213,0.65) 45%, rgba(243,244,241,0) 100%), linear-gradient(#F3F4F1, #F3F4F1) #F5E0DA',
  mint: 'radial-gradient(120% 300px at 50% -40px, #CFEFDD 0%, rgba(214,240,225,0.65) 45%, rgba(243,244,241,0) 100%), linear-gradient(#F3F4F1, #F3F4F1) #DDF1E5',
} as const

/** White V2 field, 56 tall: used for every text box on the add screens. */
export const V2_FIELD =
  'w-full h-14 bg-[#fff] border-0 rounded-[18px] px-[18px] text-white text-[16px] font-[550] placeholder:text-tertiary placeholder:font-normal outline-none focus:shadow-[inset_0_0_0_2px_#317352] focus-visible:ring-0 transition-shadow'

/** Close, the step title and "n of 4", with the dots underneath. */
export function StepHeader({ title, step, total, onClose }: { title: string; step?: number; total?: number; onClose: () => void }) {
  return (
    <div className="flex flex-col gap-2.5">
      <header className="flex items-center justify-between gap-2 h-12">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-11 h-11 rounded-full bg-[#fff] text-white flex items-center justify-center shrink-0 active:scale-95 transition-transform"
        >
          <X size={20} />
        </button>
        <h1 className="flex-1 text-center text-[17px] font-semibold text-white">{title}</h1>
        <div className="w-11 text-right text-[14px] text-secondary whitespace-nowrap">{step !== undefined && total ? `${step + 1} of ${total}` : ''}</div>
      </header>
      {step !== undefined && total ? (
        <div role="img" aria-label={`Step ${step + 1} of ${total}`} className="flex items-center justify-center gap-1.5 h-3">
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              className="h-2 rounded-full transition-[width,background-color] duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ width: i === step ? 28 : 8, background: i <= step ? '#1F2D27' : '#CAD6CF' }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** Two-way switch on a white pill. `tone="ink"` for Expense / Income, `"green"` for yes / no answers. */
export function PillSwitch<T extends string>({
  value,
  options,
  onChange,
  tone = 'ink',
  label,
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (v: T) => void
  tone?: 'ink' | 'green'
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-0.5 p-1 rounded-3xl bg-[#fff]">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={clsx(
              'flex-1 min-w-0 h-10 px-2.5 rounded-[20px] text-[14px] whitespace-nowrap truncate transition-colors',
              on ? (tone === 'ink' ? 'bg-[#1F2D27] text-[#fff] font-semibold' : 'fp-gradient font-semibold') : 'text-secondary font-medium',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** The bottom bar: an optional white Back and the green main action, disabled in pale green. */
export function StepFooter({
  onBack,
  onNext,
  nextLabel,
  disabled,
  busy,
}: {
  onBack?: () => void
  onNext: () => void
  nextLabel: string
  disabled?: boolean
  busy?: boolean
}) {
  return (
    <div className="flex gap-2.5 px-5 pt-3 pb-7 bg-bg">
      {onBack && (
        <button type="button" onClick={onBack} className="h-14 px-[22px] rounded-[28px] bg-[#fff] text-white text-[17px] font-semibold shrink-0 active:scale-[0.98] transition-transform">
          Back
        </button>
      )}
      <button
        type="button"
        onClick={onNext}
        disabled={disabled || busy}
        className={clsx(
          'flex-1 min-w-0 h-14 px-[22px] rounded-[28px] text-[17px] font-semibold tracking-[-0.01em] active:scale-[0.98] transition-transform',
          disabled ? 'bg-[#D6E2DA] text-[#7E8A83]' : 'fp-gradient',
        )}
      >
        {nextLabel}
      </button>
    </div>
  )
}

/** A V2 label over a field. */
export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-[14px] font-semibold text-white mb-2">
      {children}
    </label>
  )
}

/** Section heading on the add screens. */
export function StepTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h2 className="text-[19px] font-semibold text-white leading-snug">{children}</h2>
      {right}
    </div>
  )
}

/** A date field that reads like the boards ("Today, 20 Dec") but opens the system date picker. */
export function DateField({ id, value, onChange, max, long }: { id: string; value: string; onChange: (v: string) => void; max?: string; /** Always the full date, for narrow fields. */ long?: boolean }) {
  const d = parseISO(value)
  const label = long ? format(d, 'd MMM yyyy') : isToday(d) ? `Today, ${format(d, 'd MMM')}` : isYesterday(d) ? `Yesterday, ${format(d, 'd MMM')}` : format(d, 'd MMM yyyy')
  return (
    <div className="relative">
      <div aria-hidden className="h-14 rounded-[18px] bg-[#fff] px-[18px] flex items-center justify-between gap-2 text-[16px] font-[550] text-white whitespace-nowrap overflow-hidden">
        <span className="truncate">{label}</span>
        <CalendarDays size={20} className="text-secondary shrink-0" />
      </div>
      <input
        id={id}
        type="date"
        value={value}
        max={max ?? format(new Date(), 'yyyy-MM-dd')}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.()
          } catch {
            // Some browsers only open it from the field itself, which this already is.
          }
        }}
        aria-label={`Date, ${label}`}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer peer"
      />
      <span className="pointer-events-none absolute inset-0 rounded-[18px] peer-focus-visible:shadow-[inset_0_0_0_2px_#317352]" />
    </div>
  )
}
