import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { CreditCard, Landmark, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react-native'
import { paymentAccountRepo } from '@shared/db/repository'
import { usePaymentAccounts } from '@shared/hooks/useLiveData'
import type { PaymentAccount, PaymentAccountType } from '@shared/types'
import { Txt } from '@/components/ui'
import { confirm, notify } from '@/components/kit'
import { AccountForm } from '@/components/sections/Accounts'
import { useTheme } from '@/theme'
import { fill, ink } from '@shared/lib/tones'

const GROUPS: { type: PaymentAccountType; label: string; icon: LucideIcon; ink: string; tint: string }[] = [
  { type: 'credit_card', label: 'Credit cards', icon: CreditCard, ink: ink('#317352'), tint: fill('#E3EFE8') },
  { type: 'debit_card', label: 'Debit cards', icon: CreditCard, ink: ink('#317352'), tint: fill('#E3EFE8') },
  { type: 'bank_account', label: 'Bank accounts', icon: Landmark, ink: ink('#4263B5'), tint: fill('#E8EDFA') },
]

/** Settings › Bank accounts & cards: grouped by kind, with edit and delete, and "Add card or account" below. */
export function PaymentAccountList() {
  const t = useTheme()
  const accounts = usePaymentAccounts()
  const [editing, setEditing] = useState<PaymentAccount | 'new' | null>(null)
  const active = (accounts ?? []).filter((a) => !a.archived)

  async function remove(a: PaymentAccount) {
    if (!(await confirm(`Delete ${a.label}?`, 'Expenses you already saved stay as they are.'))) return
    try {
      await paymentAccountRepo.remove(a.id)
    } catch {
      notify('Could not delete', 'Check your internet and try again.')
    }
  }

  return (
    <View>
      {accounts && active.length === 0 && (
        <Txt size={15} color={t.secondary} style={{ lineHeight: 22, marginBottom: 24 }}>Add your bank accounts or credit cards to pick a specific one when logging an expense.</Txt>
      )}
      {GROUPS.map((g) => {
        const list = active.filter((a) => a.type === g.type)
        if (!list.length) return null
        return (
          <View key={g.type} style={{ marginBottom: 24 }}>
            <Txt weight="medium" size={14} color={t.secondary} style={{ marginBottom: 10 }}>{g.label}</Txt>
            <View style={{ backgroundColor: t.card, borderRadius: 22, paddingLeft: 16, paddingRight: 8, paddingVertical: 6, boxShadow: t.shadow }}>
              {list.map((a) => (
                <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62 }}>
                  <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: g.tint, alignItems: 'center', justifyContent: 'center' }}>
                    <g.icon size={18} color={g.ink} strokeWidth={1.7} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt weight="medium" size={15}>{a.label}</Txt>
                    {a.bankName || a.last4 ? <Txt size={13} color={t.secondary} numberOfLines={1}>{[a.bankName, a.last4 ? `ending ${a.last4}` : null].filter(Boolean).join(' · ')}</Txt> : null}
                  </View>
                  <Pressable onPress={() => setEditing(a)} accessibilityRole="button" accessibilityLabel={`Edit ${a.label}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Pencil size={18} color={t.secondary} strokeWidth={1.8} />
                  </Pressable>
                  <Pressable onPress={() => remove(a)} accessibilityRole="button" accessibilityLabel={`Delete ${a.label}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Trash2 size={18} color={t.danger} strokeWidth={1.8} />
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        )
      })}
      <Pressable onPress={() => setEditing('new')} accessibilityRole="button" style={({ pressed }) => ({ height: 56, borderRadius: 22, borderWidth: 1, borderStyle: 'dashed', borderColor: fill('#C9D3CD'), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed ? 0.7 : 1 })}>
        <Plus size={18} color={t.text} strokeWidth={2} />
        <Txt weight="semibold" size={16}>Add card or account</Txt>
      </Pressable>
      {editing && <AccountForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </View>
  )
}
