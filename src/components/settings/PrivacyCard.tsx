import { LockKeyhole } from 'lucide-react'
import { Card } from '../ui/card'

/** Says in plain words how the records are kept. */
export function PrivacyCard() {
  return (
    <div className="mb-8">
      <h3 className="text-secondary text-[13px] font-medium mb-2.5 px-1">Privacy</h3>
      <Card className="flex-row items-center gap-4">
        <span className="w-11 h-11 rounded-full bg-surface text-white flex items-center justify-center shrink-0"><LockKeyhole size={19} /></span>
        <p className="text-secondary text-[14px] leading-snug">Your amounts, names and notes are encrypted before they are saved. Our database shows only scrambled text.</p>
      </Card>
    </div>
  )
}
