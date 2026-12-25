import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { useAllCategories, useExpenses, useSavingsPlans } from '../../hooks/useLiveData'
import { expenseRepo } from '../../db/repository'
import { frequentExpenses, type Frequent } from '../../lib/frequent'
import { formatCurrency } from '../../lib/currency'
import { showUndo } from '../../lib/toast'
import { CategoryIcon } from '../ui/CategoryIcon'

/** One tap adds the same expense again, today: the last one you added, and the ones you add most. */
export function QuickRepeat({ onSaved, className }: { onSaved?: () => void; className?: string }) {
  const expenses = useExpenses()
  const categories = useAllCategories()
  const plans = useSavingsPlans()
  const [busy, setBusy] = useState<string | null>(null)

  const { last, top } = useMemo(() => frequentExpenses(expenses ?? [], categories ?? []), [expenses, categories])
  const byId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  // The last one first, then the most used, each only once.
  const chips: (Frequent & { isLast?: boolean })[] = [...(last ? [{ ...last, isLast: true }] : []), ...top.filter((t) => t.key !== last?.key)].slice(0, 6)
  if (chips.length === 0) return null

  async function repeat(f: Frequent) {
    if (busy) return
    setBusy(f.key)
    try {
      const t = f.template
      const planStillThere = t.savingsPlanId && (plans ?? []).some((p) => p.id === t.savingsPlanId)
      const saved = await expenseRepo.add({
        amount: t.amount,
        categoryId: t.categoryId,
        type: t.type,
        paymentMethod: t.paymentMethod,
        accountId: t.accountId,
        notes: t.notes,
        date: format(new Date(), 'yyyy-MM-dd'),
        pleasesGod: t.pleasesGod,
        savingsPlanId: planStillThere ? t.savingsPlanId : undefined,
      })
      showUndo(`Added ${formatCurrency(t.amount)} · ${f.label}`, () => expenseRepo.remove(saved.id))
      onSaved?.()
    } catch {
      showUndo('Could not add it. Please try again.', () => undefined, 3000)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className={className}>
      <p className="text-secondary text-[14px] font-medium mb-2.5">Your most frequent</p>
      <div className="flex gap-2 overflow-x-auto -mx-5 px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {chips.map((c) => {
          const cat = byId.get(c.template.categoryId)
          return (
            <button
              key={(c.isLast ? 'last:' : '') + c.key}
              type="button"
              onClick={() => repeat(c)}
              disabled={busy !== null}
              aria-label={`Add ${formatCurrency(c.amount)} ${c.label} again, today`}
              className="h-[54px] pl-3 pr-4 rounded-[27px] bg-[#fff] flex items-center gap-2.5 text-left shrink-0 active:scale-95 transition-transform disabled:opacity-60"
            >
              {cat && <CategoryIcon category={cat} size={20} className="text-white shrink-0" />}
              <span className="flex flex-col">
                <span className="text-white text-[14px] font-[550] whitespace-nowrap leading-tight">{c.label}</span>
                <span className="text-secondary text-[13px] leading-tight tabular-nums">{formatCurrency(c.amount)}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
