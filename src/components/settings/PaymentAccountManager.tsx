import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { PageHeader } from '../ui/PageHeader'
import { BottomSheet } from '../ui/BottomSheet'
import { Button } from '../ui/button'
import { ACCOUNT_ICONS } from '../../lib/dataIcons'
import { KIND_COLOR } from '../../lib/kinds'
import { useAllPaymentAccounts } from '../../hooks/useLiveData'
import { paymentAccountRepo } from '../../db/repository'
import { NewPaymentAccountSheet } from './NewPaymentAccountSheet'
import type { PaymentAccount, PaymentAccountType } from '../../types'

const GROUPS: { type: PaymentAccountType; label: string; color: { ink: string; tint: string } }[] = [
  { type: 'credit_card', label: 'Credit cards', color: KIND_COLOR.savings },
  { type: 'debit_card', label: 'Debit cards', color: KIND_COLOR.savings },
  { type: 'bank_account', label: 'Bank accounts', color: KIND_COLOR.need },
]

const ICON_BTN = 'w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-transform duration-[var(--duration-quick)] ease-smooth-out active:scale-95'

/** Settings › Bank accounts & cards: the list, grouped by kind, with add, edit and delete. */
export function PaymentAccountManager({ onBack, hidden }: { onBack: () => void; hidden?: boolean }) {
  const accounts = useAllPaymentAccounts()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<PaymentAccount | null>(null)
  const [removing, setRemoving] = useState<PaymentAccount | null>(null)

  const active = (accounts ?? []).filter((a) => !a.archived)

  return (
    <div className="px-5 pt-3 pb-32 md:pb-12 w-full max-w-[560px] lg:max-w-[1080px] 2xl:max-w-[1240px] mx-auto">
      <PageHeader title="Bank accounts & cards" onBack={onBack} hidden={hidden} />

      {accounts && active.length === 0 && (
        <p className="text-secondary text-[15px] leading-relaxed mb-6">
          Add your bank accounts or credit cards to pick a specific one when logging an expense.
        </p>
      )}

      <div className="lg:grid lg:grid-cols-2 lg:gap-x-6 lg:items-start">
      {GROUPS.map(({ type, label, color }) => {
        const list = active.filter((a) => a.type === type)
        if (!list.length) return null
        const Icon = ACCOUNT_ICONS[type]
        return (
          <section key={type} className="mb-6">
            <h3 className="text-secondary text-[14px] font-medium mb-2.5">{label}</h3>
            <div className="fp-glass rounded-[22px] pl-4 pr-2 py-1.5 flex flex-col">
              {list.map((a) => (
                <div key={a.id} className="flex items-center gap-3 min-h-[62px]">
                  <span className="w-[42px] h-[42px] rounded-full flex items-center justify-center shrink-0" style={{ background: color.tint, color: color.ink }}>
                    <Icon size={18} strokeWidth={1.7} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-[15px] font-[550] leading-snug [overflow-wrap:break-word]">{a.label}</p>
                    {(a.bankName || a.last4) && (
                      <p className="text-secondary text-[13px] truncate">
                        {[a.bankName, a.last4 ? `ending ${a.last4}` : null].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <button type="button" onClick={() => setEditing(a)} aria-label={`Edit ${a.label}`} className={`${ICON_BTN} text-secondary`}>
                    <Pencil size={18} strokeWidth={1.8} />
                  </button>
                  <button type="button" onClick={() => setRemoving(a)} aria-label={`Delete ${a.label}`} className={`${ICON_BTN} text-danger`}>
                    <Trash2 size={18} strokeWidth={1.8} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )
      })}
      </div>

      <button
        type="button"
        onClick={() => setCreating(true)}
        className="w-full h-14 rounded-[22px] border border-dashed border-[var(--f-c9d3cd,#c9d3cd)] flex items-center justify-center gap-2 text-white text-[16px] font-semibold transition-transform duration-[var(--duration-quick)] active:scale-[0.99]"
      >
        <Plus size={18} strokeWidth={2} /> Add card or account
      </button>

      <NewPaymentAccountSheet open={creating} onClose={() => setCreating(false)} onSaved={() => setCreating(false)} />
      <NewPaymentAccountSheet
        key={editing?.id ?? 'none'}
        open={!!editing}
        onClose={() => setEditing(null)}
        onSaved={() => setEditing(null)}
        initial={editing ?? undefined}
      />

      <BottomSheet open={!!removing} onClose={() => setRemoving(null)} label="Delete account">
        {removing && (
          <>
            <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em] mb-2">Delete {removing.label}?</h2>
            <p className="text-secondary text-[15px] leading-relaxed mb-5">Expenses you already saved stay as they are.</p>
            <div className="flex gap-3">
              <Button variant="secondary" onClick={() => setRemoving(null)}>Cancel</Button>
              <Button
                onClick={async () => {
                  await paymentAccountRepo.remove(removing.id)
                  setRemoving(null)
                }}
                className="bg-danger-fill! text-onfill!"
              >
                Delete
              </Button>
            </div>
          </>
        )}
      </BottomSheet>
    </div>
  )
}
