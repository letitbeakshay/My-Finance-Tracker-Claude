import { useMemo, useState } from 'react'
import { EmojiIcon } from '../ui/EmojiIcon'
import { Check, Plus } from 'lucide-react'
import { ACCOUNT_ICONS } from '../../lib/dataIcons'
import type { PaymentAccount, PaymentAccountType } from '../../types'
import { Chip } from '../ui/Chip'
import { NewPaymentAccountSheet } from '../settings/NewPaymentAccountSheet'

interface PaymentAccountPickerProps {
  accounts: PaymentAccount[]
  accountType: PaymentAccountType
  value: string | null
  onChange: (accountId: string) => void
  /** Large full-width choices. */
  big?: boolean
}

export function PaymentAccountPicker({
  accounts,
  accountType,
  value,
  onChange,
  big,
}: PaymentAccountPickerProps) {
  const [creating, setCreating] = useState(false)
  const filtered = useMemo(
    () => accounts.filter((a) => a.type === accountType || (accountType === 'debit_card' && a.type === 'bank_account')),
    [accounts, accountType],
  )

  const addLabel = accountType === 'bank_account' ? 'Add account' : 'Add card'
  return (
    <>
      {big ? (
        <div className="flex flex-col gap-2.5">
          {filtered.map((a) => {
            const selected = value === a.id
            const I = ACCOUNT_ICONS[a.type]
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => onChange(a.id)}
                aria-pressed={selected}
                className={`min-h-[64px] py-3 rounded-[22px] flex items-center gap-3.5 px-[18px] text-left transition-colors active:scale-[0.99] ${selected ? 'fp-action' : 'bg-card text-white shadow-[0_1px_3px_rgba(31,45,39,0.05)]'}`}
              >
                <I size={22} className="shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold [overflow-wrap:break-word]">{a.label}</span>
                  {(a.bankName || a.last4) && (
                    <span className={`block text-[13px] truncate ${selected ? 'text-[#E6F2EB]' : 'text-secondary'}`}>{[a.bankName, a.last4 ? `ending ${a.last4}` : null].filter(Boolean).join(', ')}</span>
                  )}
                </span>
                {selected && <Check size={20} className="shrink-0" />}
              </button>
            )
          })}
          <button type="button" onClick={() => setCreating(true)} className="h-14 rounded-[22px] border-[1.5px] border-dashed border-[var(--f-c9d3cd,#c9d3cd)] text-white text-[15px] font-semibold flex items-center justify-center gap-2">
            <Plus size={18} /> {addLabel}
          </button>
        </div>
      ) : (
      <div className="flex flex-wrap gap-2">
        {filtered.map((a) => (
          <Chip key={a.id} selected={value === a.id} onClick={() => onChange(a.id)} className="h-10 px-3.5 text-[14px]">
            <EmojiIcon emoji={a.icon} size={16} />
            <span>{a.label}</span>
          </Chip>
        ))}
        <Chip onClick={() => setCreating(true)} className="h-10 px-3.5 text-[14px]">
          <span>＋</span>
          <span>{accountType === 'bank_account' ? 'Add account' : 'Add card'}</span>
        </Chip>
      </div>
      )}

      <NewPaymentAccountSheet
        open={creating}
        onClose={() => setCreating(false)}
        defaultType={accountType}
        onSaved={(account) => {
          setCreating(false)
          onChange(account.id)
        }}
      />
    </>
  )
}
