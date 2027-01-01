import { useState, type ReactNode } from 'react'
import { format, parseISO } from 'date-fns'
import { BottomSheet } from '../ui/BottomSheet'
import { Button } from '../ui/button'
import { AddExpenseScreen } from '../add/AddExpenseScreen'
import { expenseRepo } from '../../db/repository'
import type { Category, Expense, PaymentAccount } from '../../types'
import { EXPENSE_TYPE_COLORS as TYPE_COLOR, EXPENSE_TYPE_LABELS, PAYMENT_METHOD_LABELS } from '../../types'
import { formatCurrency } from '../../lib/currency'
import { useAllCategories } from '../../hooks/useLiveData'
import { categoryPath } from '../../lib/categoryTree'
import { EmojiIcon } from '../ui/EmojiIcon'
import { Users } from 'lucide-react'
import { openSplits } from '../../lib/splitNav'
import { useBack } from '../../lib/backStack'

interface TransactionSheetProps {
  expense: Expense | null
  category?: Category
  account?: PaymentAccount
  onClose: () => void
}

export function TransactionSheet({ expense, category, account, onClose }: TransactionSheetProps) {
  const allCategories = useAllCategories()
  const [editing, setEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  useBack(editing, () => setEditing(false))

  if (!expense) return null

  async function handleDelete() {
    await expenseRepo.remove(expense!.id)
    setConfirmingDelete(false)
    onClose()
  }

  if (editing) {
    return (
      <div className="fixed inset-0 max-w-[560px] md:max-w-none mx-auto z-[70] fp-page pt-[env(safe-area-inset-top)] md:pt-[var(--topbar-h)]">
        <AddExpenseScreen
          editExpense={expense}
          onDone={() => {
            setEditing(false)
            onClose()
          }}
          onCancel={() => setEditing(false)}
        />
      </div>
    )
  }

  return (
    <BottomSheet open={!!expense} onClose={onClose}>
      <div className="flex items-center gap-4 mb-6">
        <div className="w-14 h-14 rounded-full bg-card border border-border flex items-center justify-center text-2xl">
          <EmojiIcon emoji={category?.icon} name={category?.name} size={24} />
        </div>
        <div>
          <p className="fp-amount text-white text-[24px] leading-none">
            {formatCurrency(expense.amount)}
          </p>
          <p className="text-secondary text-[14px]">
            {categoryPath(category, new Map((allCategories ?? []).map((c) => [c.id, c])))}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 mb-7">
        <Row
          label="Type"
          value={
            <span
              className="px-2.5 py-1 rounded-full text-[13px] font-semibold"
              style={{
                background: `color-mix(in srgb, ${TYPE_COLOR[expense.type]} 14%, transparent)`,
                color: TYPE_COLOR[expense.type],
              }}
            >
              {EXPENSE_TYPE_LABELS[expense.type]}
            </span>
          }
        />
        <Row
          label="Necessary?"
          value={
            expense.pleasesGod === undefined ? (
              '—'
            ) : (
              <span className={expense.pleasesGod ? 'text-positive font-semibold' : 'text-danger font-semibold'}>
                {expense.pleasesGod ? 'Yes' : 'No'}
              </span>
            )
          }
        />
        <Row label="Payment method" value={PAYMENT_METHOD_LABELS[expense.paymentMethod]} />
        {account && (
          <Row
            label={account.type === 'credit_card' ? 'Credit Card' : 'Bank account'}
            value={
              account.last4 ? `${account.label} · •••• ${account.last4}` : account.label
            }
          />
        )}
        <Row label="Date" value={format(parseISO(expense.date), 'd MMMM yyyy')} />
        <Row label="Notes" value={expense.notes || '—'} />
      </div>

      {confirmingDelete ? (
        <div className="flex flex-col gap-3">
          <p className="text-secondary text-[14px] text-center">Delete this expense?</p>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setConfirmingDelete(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleDelete}
              className="bg-danger-fill! text-onfill!"
            >
              Delete
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
        <Button
          onClick={() => {
            const id = expense.id
            onClose()
            openSplits({ expenseId: id })
          }}
        >
          <Users size={18} /> Split with friends
        </Button>
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button variant="secondary" onClick={() => setConfirmingDelete(true)} className="text-danger!">
            Delete
          </Button>
        </div>
        </div>
      )}
    </BottomSheet>
  )
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-secondary text-[14px]">{label}</span>
      <span className="text-white text-[14px] font-medium max-w-[60%] text-right truncate">
        {value}
      </span>
    </div>
  )
}
