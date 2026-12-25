import { useMemo } from 'react'
import { format } from 'date-fns'
import { useAllCategories, useExpenses, useIncomes, useLoans, useSettings } from '../../hooks/useLiveData'
import { debtSummary, monthPlan } from '../../lib/stewardship'
import { personalOnly, reimbursableIds } from '../../lib/reimbursement'
import { MonthReportSheet } from './MonthReportSheet'

/** "Share this month": a month's report as a picture or PDF. Its data loads only while it is open. */
export function MonthReport({ name, month: chosen, onClose }: { name?: string; month?: Date; onClose: () => void }) {
  const expenses = useExpenses()
  const incomes = useIncomes()
  const categories = useAllCategories()
  const loans = useLoans()
  const settings = useSettings()
  const month = useMemo(() => chosen ?? new Date(), [chosen])
  const reimbursable = useMemo(() => reimbursableIds(categories ?? []), [categories])
  const own = useMemo(() => personalOnly(expenses ?? [], reimbursable), [expenses, reimbursable])
  const plan = useMemo(() => (incomes && settings ? monthPlan(own, incomes, month, settings) : null), [own, incomes, settings, month])
  return (
    <MonthReportSheet
      open
      onClose={onClose}
      month={month}
      plan={plan}
      expenses={own.filter((e) => e.date.startsWith(format(month, 'yyyy-MM')))}
      categories={categories ?? []}
      owed={debtSummary(loans ?? []).owed}
      name={name}
    />
  )
}
