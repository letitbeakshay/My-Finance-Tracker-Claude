import clsx from 'clsx'
import { ChevronRight } from 'lucide-react'

export interface PreviewRow {
  label: string
  /** Missing and needed before saving when undefined. */
  value?: string
  onEdit: () => void
}

/** Everything about to be saved, at the end of the last step. Tapping a line goes to where it is changed. */
export function ExpensePreview({ rows, necessary, onNecessary }: { rows: PreviewRow[]; necessary: boolean | null; onNecessary: (v: boolean) => void }) {
  return (
    <section aria-label="Preview" className="rounded-[22px] bg-card px-4 py-1.5">
      {rows.map((r) => (
        <button key={r.label} type="button" onClick={r.onEdit} aria-label={`${r.label}: ${r.value ?? 'choose'}. Change`} className="w-full min-h-[50px] py-2.5 flex items-center gap-3 text-left border-b border-border">
          <span className="text-secondary text-[14px] w-[88px] shrink-0">{r.label}</span>
          <span className={clsx('flex-1 min-w-0 text-right text-[15px] font-[550] [overflow-wrap:anywhere]', r.value ? 'text-white' : 'text-[var(--i-a85f1e,#a85f1e)]')}>{r.value ?? 'Choose'}</span>
          <ChevronRight size={17} className="text-tertiary shrink-0" />
        </button>
      ))}
      <div className="min-h-[56px] py-2 flex items-center justify-between gap-3">
        <span className="text-secondary text-[14px]">Was it necessary?</span>
        <div role="group" aria-label="Was it necessary?" className="flex gap-1.5">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={necessary === v}
              onClick={() => onNecessary(v)}
              className={clsx('h-10 px-5 rounded-full text-[14px] font-semibold transition-colors', necessary === v ? 'fp-action' : 'bg-bg text-white')}
            >
              {v ? 'Yes' : 'No'}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
