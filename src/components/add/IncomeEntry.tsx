import type { ReactNode } from 'react'
import { IncomeForm } from '../data/AddIncomeSheet'
import { usePaymentAccounts, useSettings } from '../../hooks/useLiveData'
import { StepHeader, StepTitle } from './WizardChrome'
import { VERSES } from '../../lib/scripture'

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
    <div className="flex flex-col lg:flex-row lg:justify-center lg:gap-10 h-[calc(100%+var(--topbar-h))] -mt-[var(--topbar-h)] pt-[var(--topbar-h)] bg-bg">
      <div className="flex-1 min-h-0 min-w-0 w-full max-w-[560px] mx-auto lg:mx-0 flex flex-col">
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

      {/* Beside the form on computers, where an expense shows its preview. */}
      <aside className="hidden lg:block w-[300px] xl:w-[360px] shrink-0 pt-[92px] pb-7 pr-5 xl:pr-0 overflow-y-auto">
        <StepTitle>First fruits</StepTitle>
        <div className="rounded-[22px] bg-[var(--f-e9e5f8,#e9e5f8)] p-[18px] flex flex-col gap-3">
          {(settings?.givingPercent ?? 10) > 0 && <p className="text-[15px] leading-[1.5] text-white">When you save it, we show you {settings?.givingPercent ?? 10}% of this income to give first. Money paid back to you is not counted.</p>}
          <p className="text-[14px] leading-[1.5] text-secondary">“{VERSES.firstFruits.text}” {VERSES.firstFruits.ref}</p>
        </div>
      </aside>
    </div>
  )
}
