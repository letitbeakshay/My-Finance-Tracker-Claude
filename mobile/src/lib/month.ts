import { useEffect, useMemo } from 'react'
import { isSameMonth, parseISO } from 'date-fns'
import { useAllCategories, useExpenses, useIncomes, useSettings } from '@shared/hooks/useLiveData'
import { earnedOnly, personalOnly, reimbursableIds } from '@shared/lib/reimbursement'
import { monthlyTrend } from '@shared/lib/trend'
import { setCurrency } from '@shared/lib/currency'
import type { Category } from '@shared/types'

/**
 * This month's money, worked out with the same rules as the web app: reimbursable spending is left out
 * of your own totals, and reimbursements are left out of income.
 */
export function useMonth(when: Date = new Date()) {
  const key = `${when.getFullYear()}-${when.getMonth()}`
  const expenses = useExpenses()
  const incomes = useIncomes()
  const categories = useAllCategories()
  const settings = useSettings()

  // The money format follows the account's setting, as on the web.
  useEffect(() => {
    if (settings?.currency) setCurrency(settings.currency)
  }, [settings?.currency])

  return useMemo(() => {
    const [y, mo] = key.split('-').map(Number)
    const month = new Date(y, mo, 1)
    const cats = categories ?? []
    const byId = new Map<string, Category>(cats.map((c) => [c.id, c]))
    const reimbursable = reimbursableIds(cats)
    const own = personalOnly(expenses ?? [], reimbursable)
    const earned = earnedOnly(incomes ?? [])
    const inMonth = <T extends { date: string }>(rows: T[]) => rows.filter((r) => isSameMonth(parseISO(r.date), month))
    const monthExpenses = inMonth(own)
    const monthIncomes = inMonth(earned)
    const spent = monthExpenses.reduce((s, e) => s + e.amount, 0)
    const income = monthIncomes.reduce((s, i) => s + i.amount, 0)
    return {
      loading: !expenses || !incomes || !categories,
      expenses: expenses ?? [],
      /** Every expense of your own (reimbursable spending left out), all months. */
      ownExpenses: own,
      categories: cats,
      byId,
      settings,
      monthExpenses,
      monthIncomes: inMonth(incomes ?? []),
      /** Every income ever recorded (reimbursements included; the shared rules leave them out where needed). */
      allIncomes: incomes ?? [],
      spent,
      income,
      expenseTrend: monthlyTrend(own, month),
      incomeTrend: monthlyTrend(earned, month),
    }
  }, [expenses, incomes, categories, settings, key])
}

export function greeting(now = new Date()) {
  const h = now.getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}
