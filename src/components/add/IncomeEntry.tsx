import type { ReactNode } from 'react'
import { IncomeForm } from '../data/AddIncomeSheet'
import { usePaymentAccounts, useSettings } from '../../hooks/useLiveData'
import { GLOW, StepHeader } from './WizardChrome'

/** Adding income from the entry screen, full screen, with the Expense / Income switch at the top. */
export function IncomeEntry({
  onDone,
  onCancel,
  onGive,
  toggle,
}: {
  onDone: () => void
  onCancel: () => void
  onGive?: (amount: number) => void
  toggle: ReactNode
}) {
  const settings = useSettings()
  const accounts = usePaymentAccounts()
  return (
    <div className="flex flex-col h-[calc(100%+var(--topbar-h))] -mt-[var(--topbar-h)] pt-[var(--topbar-h)]" style={{ background: GLOW.mint }}>
      <div className="px-5 pt-3 flex flex-col gap-3">
        <StepHeader title="Income" onClose={onCancel} />
        {toggle}
      </div>
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-5 pt-4 pb-7">
        <IncomeForm
          open
          embedded
          onClose={onDone}
          bankAccounts={(accounts ?? []).filter((a) => a.type === 'bank_account')}
          givingPercent={settings?.givingPercent ?? 10}
          onGive={onGive}
        />
      </div>
    </div>
  )
}
