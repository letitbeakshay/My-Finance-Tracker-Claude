import { useCallback, useEffect, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { AlertCircle, Check, Copy, Loader2 } from 'lucide-react'
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { Button } from '../components/ui/button'
import type { FeedbackKind } from '../lib/feedback'
import type { Day, Feedback, Unit } from './api'

export const FIELD =
  'w-full h-12 bg-[#fff] rounded-[16px] px-4 text-white text-[16px] font-medium placeholder:text-tertiary placeholder:font-normal outline-none border border-border focus:border-primary focus:shadow-[inset_0_0_0_1px_#317352]'

export const day = (iso: string) => format(parseISO(iso), 'd MMM yyyy')
export const ago = (iso: string) => `${formatDistanceToNowStrict(parseISO(iso))} ago`

/** Loads something, and loads it again with `reload`. Old data stays on screen while the new arrives. */
export function useLoad<T>(load: () => Promise<T>, key = '') {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [round, setRound] = useState(0)
  useEffect(() => {
    let live = true
    load().then(
      (d) => {
        if (!live) return
        setData(d)
        setError('')
      },
      (e: Error) => live && setError(e.message),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, round])
  return { data, error, reload: useCallback(() => setRound((r) => r + 1), []) }
}

export function Problem({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-[18px] px-4 py-3 text-[14px] leading-snug text-danger bg-[#f6e4e0]">
      <AlertCircle size={18} className="shrink-0 mt-px" />
      <span className="flex-1">{children}</span>
      {retry && <button type="button" onClick={retry} className="font-semibold underline shrink-0">Try again</button>}
    </div>
  )
}

/** The usual wrapper: a spinner, a problem, or the content. */
export function Loaded<T>({ from, children }: { from: { data: T | null; error: string; reload: () => void }; children: (data: T) => ReactNode }) {
  if (from.error && !from.data) return <Problem retry={from.reload}>{from.error}</Problem>
  if (!from.data) return <div className="py-16 flex justify-center text-secondary" aria-busy="true"><Loader2 className="animate-spin" /></div>
  return <>{children(from.data)}</>
}

export function Heading({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
      <div className="min-w-0">
        <h1 className="text-white text-[26px] font-semibold leading-tight tracking-[-0.02em]">{title}</h1>
        {sub && <p className="text-secondary text-[14px] mt-1">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

export const Card = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={clsx('bg-card rounded-[22px] shadow-[0_1px_3px_rgba(31,45,39,0.05)]', className)}>{children}</div>
)

const TONES = {
  green: 'bg-savings-soft text-savings',
  blue: 'bg-need-soft text-need',
  amber: 'bg-record-soft text-record',
  grey: 'bg-surface text-secondary',
}
export const Tag = ({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) => (
  <span className={clsx('inline-flex items-center h-6 px-2.5 rounded-full text-[12px] font-semibold whitespace-nowrap', TONES[tone])}>{children}</span>
)

/** How notes from users are named and coloured. */
export const KIND_TAG: Record<FeedbackKind, { tone: 'green' | 'amber' | 'blue'; label: string }> = {
  idea: { tone: 'green', label: 'Suggestion' },
  problem: { tone: 'amber', label: 'Problem' },
  other: { tone: 'blue', label: 'Feedback' },
}
export const replyUrl = (f: Feedback) =>
  `mailto:${encodeURIComponent(f.email ?? '')}?subject=${encodeURIComponent('Your note to Faithful Portion')}&body=${encodeURIComponent(`\n\nYou wrote:\n${f.message.slice(0, 1000)}`)}`

/** Copies, then says so for a moment. */
export function CopyButton({ text, label, plain }: { text: string; label: string; plain?: boolean }) {
  const [done, setDone] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setDone(true)
      window.setTimeout(() => setDone(false), 1600)
    } catch {
      window.prompt('Copy this:', text)
    }
  }
  return (
    <Button size="sm" variant={plain ? 'ghost' : 'secondary'} onClick={copy} className="h-10 px-3.5 text-[13px]">
      {done ? <Check size={15} /> : <Copy size={15} />} {done ? 'Copied' : label}
    </Button>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 min-w-0">
      <span className="text-white text-[14px] font-semibold">{label}</span>
      {children}
      {hint && <span className="text-secondary text-[13px]">{hint}</span>}
    </label>
  )
}

export function Search({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} className={clsx(FIELD, 'mb-4')} />
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="text-secondary text-[15px] text-center py-12">{children}</p>

/** One measure, one column per day (or week, or month), with its own scale. Point at one (or use the arrow keys) to read it. */
export function DayChart({ title, note, days, unit = 'day', of, average }: { title: string; note: string; days: Day[]; unit?: Unit; of: keyof Omit<Day, 'day'>; /** Show the daily average instead of the total: adding up the same people day after day means nothing. */ average?: boolean }) {
  const [at, setAt] = useState<number | null>(null)
  const values = days.map((d) => d[of])
  const total = values.reduce((a, b) => a + b, 0)
  const top = Math.max(1, ...values)
  const headline = average ? Math.round((total / values.length) * 10) / 10 : total
  const shown = at === null ? null : days[at]
  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-white text-[15px] font-semibold">{title}</h2>
        <span className="text-secondary text-[13px]" aria-live="polite">{shown ? unit === 'month' ? format(parseISO(shown.day), 'MMMM yyyy') : unit === 'week' ? `Week from ${format(parseISO(shown.day), 'd MMM')}` : format(parseISO(shown.day), 'EEE d MMM') : note}</span>
      </div>
      <p className="text-white text-[28px] font-semibold leading-tight mt-1 mb-3">{(shown ? shown[of] : headline).toLocaleString()}</p>
      <div
        tabIndex={0}
        role="img"
        aria-label={`${title}: ${average ? `${headline} a ${unit} on average` : total} over ${days.length} ${unit}s, at most ${top} in a ${unit}. Use the arrow keys to read each ${unit}.`}
        className="relative h-[92px] flex items-stretch gap-[2px] rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault()
          setAt((i) => Math.min(days.length - 1, Math.max(0, (i ?? days.length) + (e.key === 'ArrowLeft' ? -1 : 1))))
        }}
      >
        <span className="absolute inset-x-0 bottom-0 h-px bg-border" />
        {values.map((v, i) => (
          <span key={days[i].day} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} className="relative flex-1 min-w-0 flex items-end justify-center">
            {v > 0 && (
              <span
                className="w-full max-w-[22px] rounded-t-[4px] bg-primary transition-opacity duration-[var(--duration-quick)]"
                style={{ height: `${Math.max(4, (v / top) * 100)}%`, opacity: at === null || at === i ? 1 : 0.4 }}
              />
            )}
          </span>
        ))}
      </div>
      <div className="flex justify-between text-secondary text-[12px] mt-1.5">
        <span>{format(parseISO(days[0].day), unit === 'month' ? 'MMM yyyy' : 'd MMM')}</span>
        <span>{unit === 'day' ? 'Today' : `This ${unit}`}</span>
      </div>
    </Card>
  )
}
