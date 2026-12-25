import { getCurrency } from '../../lib/currency'
import { useRef, useEffect, useState, type RefObject } from 'react'

interface AmountInputProps {
  value: string
  onChange: (value: string) => void
  /** Lets the screen focus the field from a tap anywhere (needed on iPhone). */
  inputRef?: RefObject<HTMLInputElement | null>
}

/** The big amount. The ₹ and the number are centred together and the field hugs what is typed. */
export function AmountInput({ value, onChange, inputRef }: AmountInputProps) {
  const ownRef = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? ownRef
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    ref.current?.focus()
  }, [ref])

  function handleChange(raw: string) {
    let next = raw.replace(/[^0-9.]/g, '')
    const parts = next.split('.')
    if (parts.length > 2) next = `${parts[0]}.${parts[1]}`
    if (parts[1]?.length > 2) next = `${parts[0]}.${parts[1].slice(0, 2)}`
    onChange(next)
  }

  const length = Math.max(1, value.length)
  // Long amounts shrink a little so they always fit on a phone.
  const size = length > 9 ? 38 : length > 7 ? 46 : length > 5 ? 54 : 60
  const empty = !value

  return (
    <div className="flex items-baseline justify-center max-w-full cursor-text" onClick={() => ref.current?.focus()}>
      <span
        className={`font-semibold leading-none tracking-[-0.05em] ${empty ? 'text-tertiary/70' : 'text-white'}`}
        style={{ fontSize: size }}
      >
        {getCurrency().symbol.trim()}
      </span>
      <input
        ref={ref}
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        inputMode="decimal"
        placeholder="0"
        autoComplete="off"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-label={focused || value ? 'Amount' : 'Amount, type or drag the scale'}
        style={{ width: `${length}ch`, minWidth: '1ch', maxWidth: '100%', fontSize: size }}
        className="bg-transparent border-0 outline-none text-white font-semibold leading-none tracking-[-0.05em] text-left tabular-nums placeholder:text-tertiary/70"
      />
    </div>
  )
}
