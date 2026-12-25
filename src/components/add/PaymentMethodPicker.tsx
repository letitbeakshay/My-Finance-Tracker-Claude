import type { PaymentMethod } from '../../types'
import { PAYMENT_METHOD_LABELS } from '../../types'
import { PAYMENT_METHODS, PAYMENT_METHOD_ICONS } from '../../lib/paymentIcons'
import clsx from 'clsx'
import { Chip } from '../ui/Chip'

interface PaymentMethodPickerProps {
  value: PaymentMethod
  onChange: (method: PaymentMethod) => void
  /** Large tap targets, with UPI as the big first choice. */
  big?: boolean
}

export function PaymentMethodPicker({ value, onChange, big }: PaymentMethodPickerProps) {
  if (big) {
    // V2: white pills that wrap, the chosen one solid green.
    return (
      <div role="radiogroup" aria-label="How did you pay?" className="flex flex-wrap gap-2">
        {PAYMENT_METHODS.map((method) => {
          const selected = value === method
          const I = PAYMENT_METHOD_ICONS[method]
          return (
            <button
              key={method}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(method)}
              className={clsx(
                'h-11 pl-3.5 pr-4 rounded-[22px] inline-flex items-center gap-2 text-[14px] whitespace-nowrap transition-colors active:scale-[0.98]',
                selected ? 'fp-gradient font-semibold' : 'bg-[#fff] text-white font-medium',
              )}
            >
              <I size={17} />
              {PAYMENT_METHOD_LABELS[method]}
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {PAYMENT_METHODS.map((method) => (
        <Chip key={method} selected={value === method} onClick={() => onChange(method)} className="h-10 px-3.5 text-[14px]">
          <span>{(() => { const I = PAYMENT_METHOD_ICONS[method]; return <I size={16} /> })()}</span>
          <span>{PAYMENT_METHOD_LABELS[method]}</span>
        </Chip>
      ))}
    </div>
  )
}
