import type { Category, Expense, Income } from '../types'

/** Ids of reimbursable categories, plus everything under them. */
export function reimbursableIds(categories: Category[]) {
  const roots = new Set(categories.filter((c) => c.reimbursable).map((c) => c.id))
  const ids = new Set(roots)
  for (const c of categories) if (c.parentId && roots.has(c.parentId)) ids.add(c.id)
  return ids
}

/** Spending that is your own: reimbursable expenses are paid back, so they are left out. */
export function personalOnly(expenses: Expense[], reimbursable: Set<string>) {
  return reimbursable.size === 0 ? expenses : expenses.filter((e) => !reimbursable.has(e.categoryId))
}

export function pendingReimbursements(expenses: Expense[], reimbursable: Set<string>) {
  return expenses.filter((e) => reimbursable.has(e.categoryId) && !e.reimbursed)
}

/** Money that came back to you for something you paid on someone else's behalf. It is not earned income. */
export const REIMBURSEMENT_PREFIX = 'Reimbursement'

export function isReimbursementIncome(income: Pick<Income, 'source'>) {
  return income.source.trim().toLowerCase().startsWith(REIMBURSEMENT_PREFIX.toLowerCase())
}

/** Income you earned: what first fruits, saving targets and your monthly totals are worked out from. */
export function earnedOnly<T extends Pick<Income, 'source'>>(incomes: T[]) {
  return incomes.filter((i) => !isReimbursementIncome(i))
}

/** The line under the total waiting to come back: how many expenses and how many splits with friends. */
export function waitingLine(expenses: number, splits: number) {
  const parts = [expenses && `${expenses} ${expenses === 1 ? 'expense' : 'expenses'}`, splits && `${splits} ${splits === 1 ? 'split' : 'splits'} with friends`].filter(Boolean)
  return parts.length ? `${parts.join(' and ')} waiting` : 'Nothing pending. All paid back.'
}
