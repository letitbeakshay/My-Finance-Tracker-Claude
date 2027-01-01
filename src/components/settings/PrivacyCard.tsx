import { Lock } from 'lucide-react'

/** Says in plain words how the records are kept. */
export function PrivacyCard() {
  return (
    <div className="flex items-center gap-3.5 mb-7">
      <span className="w-[42px] h-[42px] rounded-full bg-[var(--f-e3efe8,#e3efe8)] text-accent-ink flex items-center justify-center shrink-0">
        <Lock size={18} strokeWidth={1.8} />
      </span>
      <p className="text-secondary text-[14px] leading-snug">Your amounts, names and notes are encrypted before they are saved. Our database shows only scrambled text.</p>
    </div>
  )
}
