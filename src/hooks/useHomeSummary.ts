import { useMemo } from 'react'
import { addMonths, differenceInCalendarDays, format, isSameMonth, parseISO, setDate, startOfDay, subMonths } from 'date-fns'
import {
  useAllCategories,
  useAllPaymentAccounts,
  useBudgetItems,
  useEffectiveBudgets,
  useExpenses,
  useIncomes,
  useLoans,
  useSavingsPlans,
  useSettings,
  useSplitEvents,
  useSplits,
} from './useLiveData'
import { budgetProgress } from '../lib/budgets'
import { parentMap } from '../lib/categoryTree'
import { itemsForMonth } from '../lib/planMonth'
import { loanStats } from '../lib/loanMath'
import { loanDues, type LoanDue } from '../lib/loanDue'
import { monthPlan } from '../lib/stewardship'
import { planProgress } from '../lib/savings'
import { earnedOnly, isReimbursementIncome, pendingReimbursements, personalOnly, reimbursableIds } from '../lib/reimbursement'
import { pendingSplits } from '../lib/splits'
import type { Kind } from '../lib/kinds'
import type { Category, Expense, Income } from '../types'

/** One row of Home's recent transactions. */
export interface RecentRow {
  key: string
  kind: 'expense' | 'income'
  title: string
  subtitle: string
  amount: number
  date: string
  /** The colour family of its disc. */
  colour: Kind
  category?: Category
  expense?: Expense
  income?: Income
}

/** A payment due soon: a loan EMI or a credit card bill. */
export interface DueItem {
  key: string
  title: string
  sub: string
  amount: number
  date: Date
  loanId?: string
}

/** A change against last month, compared at the same point in the month so it is fair early on. */
export interface Change {
  pct: number
  up: boolean
  prevLabel: string
}

export interface HomeSummary {
  month: Date
  spent: number
  /** The overall budget (the month's plan, or the overall limit); null when none is set. */
  budget: { limit: number; remaining: number; pct: number } | null
  income: number
  incomeChange: Change | null
  expenseChange: Change | null
  recent: RecentRow[]
  upcoming: { total: number; count: number; items: DueItem[] }
  /** This month's loan payments, to tick off. */
  loanDues: LoanDue[]
  budgets: { pct: number | null; over: number; count: number }
  cards: { spent: number; count: number }
  giving: { given: number; remaining: number; target: number }
  /** Expenses waiting to be paid back, and what friends still owe you on splits. */
  reimbursements: { total: number; count: number }
  savings: { saved: number; count: number }
}

function nextCardDue(dueDay: number, today: Date) {
  let d = setDate(today, Math.min(dueDay, 28))
  if (d < today) d = addMonths(d, 1)
  return d
}

const sum = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0)
const filterByMonth = <T extends { date: string }>(rows: T[], month: Date) => rows.filter((r) => isSameMonth(parseISO(r.date), month))

/** A % change, or null when there is nothing fair to compare with. */
function change(now: number, before: number, prev: Date): Change | null {
  if (before <= 0) return null
  const pct = ((now - before) / before) * 100
  if (!isFinite(pct) || Math.abs(pct) > 300) return null
  return { pct: Math.abs(pct), up: pct >= 0, prevLabel: format(prev, 'MMM') }
}

/**
 * Everything Home shows, worked out in one place so the web and phone apps show the same numbers.
 * Undefined until the data has loaded.
 */
export function useHomeSummary(): HomeSummary | undefined {
  const expenses = useExpenses()
  const incomes = useIncomes()
  const loans = useLoans()
  const categories = useAllCategories()
  const accounts = useAllPaymentAccounts()
  const budgets = useEffectiveBudgets()
  const planItems = useBudgetItems()
  const settings = useSettings()
  const plans = useSavingsPlans()
  const splits = useSplits()
  const splitEvents = useSplitEvents()

  return useMemo(() => {
    if (!expenses || !incomes || !categories) return undefined
    const today = startOfDay(new Date())
    const prev = subMonths(today, 1)
    const reimbursable = reimbursableIds(categories)
    const parents = parentMap(categories)
    const catMap = new Map(categories.map((c) => [c.id, c]))
    const accMap = new Map((accounts ?? []).map((a) => [a.id, a]))

    const personal = personalOnly(expenses, reimbursable)
    const monthAll = filterByMonth(expenses, today)
    const monthOwn = filterByMonth(personal, today)
    const spent = sum(monthOwn)
    const soFar = <T extends { date: string }>(rows: T[]) => rows.filter((r) => parseISO(r.date).getDate() <= today.getDate())
    const earned = earnedOnly(incomes)
    const income = sum(filterByMonth(earned, today))

    // The overall budget: the month's plan total when there is a plan, else the overall limit.
    const planTotal = sum(itemsForMonth(planItems, today))
    const progress = budgets ? budgetProgress(budgets, expenses, today, { parents, reimbursable, overallLimit: planTotal }) : null
    const overall = progress?.overall ?? null

    // Recent: the last six expenses and incomes together.
    const rows: RecentRow[] = [
      ...expenses.slice(0, 12).map<RecentRow>((e) => {
        const c = catMap.get(e.categoryId)
        const top = c?.parentId ? catMap.get(c.parentId) : undefined
        return {
          key: `e:${e.id}`,
          kind: 'expense',
          title: e.notes?.trim() || c?.name || 'Expense',
          subtitle: (top && reimbursable.has(e.categoryId) ? `${top.name} (${c?.name})` : c?.name) ?? 'Other',
          amount: e.amount,
          date: e.date,
          colour: reimbursable.has(e.categoryId) ? 'record' : e.type,
          category: c,
          expense: e,
        }
      }),
      ...incomes.slice(0, 12).map<RecentRow>((i) => ({
        key: `i:${i.id}`,
        kind: 'income',
        title: i.source,
        subtitle: isReimbursementIncome(i) ? 'Paid back' : (i.accountId && accMap.get(i.accountId)?.label) || 'Income',
        amount: i.amount,
        date: i.date,
        colour: 'income',
        income: i,
      })),
    ]
      .sort((a, b) => (a.date === b.date ? (b.expense?.createdAt ?? b.income?.createdAt ?? 0) - (a.expense?.createdAt ?? a.income?.createdAt ?? 0) : a.date < b.date ? 1 : -1))
      .slice(0, 6)

    // Upcoming payments in the next two weeks (and anything overdue).
    const due: DueItem[] = []
    for (const loan of loans ?? []) {
      if (loan.closed || loan.kind !== 'borrowed' || !loan.nextDueDate) continue
      const date = parseISO(loan.nextDueDate)
      if (differenceInCalendarDays(date, today) > 14) continue
      due.push({ key: `l:${loan.id}`, title: loan.name, sub: 'Loan EMI', amount: loan.emi ?? loanStats(loan).emi, date, loanId: loan.id })
    }
    const cardAccounts = (accounts ?? []).filter((a) => a.type === 'credit_card' && !a.archived)
    let cardSpent = 0
    let cardsUsed = 0
    for (const a of cardAccounts) {
      const onCard = sum(monthAll.filter((e) => e.accountId === a.id))
      if (onCard > 0) {
        cardSpent += onCard
        cardsUsed += 1
      }
      if (!a.dueDay || onCard <= 0) continue
      const date = nextCardDue(a.dueDay, today)
      if (differenceInCalendarDays(date, today) > 14) continue
      due.push({ key: `c:${a.id}`, title: a.label, sub: 'Card bill', amount: onCard, date })
    }
    due.sort((a, b) => a.date.getTime() - b.date.getTime())

    const plan = settings ? monthPlan(personal, incomes, today, settings) : null
    const waiting = pendingReimbursements(expenses, reimbursable)
    const owedSplits = splitEvents ? pendingSplits(splits ?? [], splitEvents, new Set(waiting.map((e) => e.id))) : []
    const openPlans = (plans ?? []).filter((p) => !p.closed)

    return {
      month: today,
      spent,
      budget: overall ? { limit: overall.limit, remaining: overall.remaining, pct: overall.pct } : null,
      income,
      incomeChange: change(sum(soFar(filterByMonth(earned, today))), sum(soFar(filterByMonth(earned, prev))), prev),
      expenseChange: change(sum(soFar(monthOwn)), sum(soFar(filterByMonth(personal, prev))), prev),
      recent: rows,
      upcoming: { total: sum(due), count: due.length, items: due },
      loanDues: loanDues(loans ?? [], expenses, categories, today),
      budgets: {
        pct: overall ? overall.pct : null,
        over: (progress?.categories ?? []).filter((l) => l.status === 'over').length + (overall?.status === 'over' ? 1 : 0),
        count: (progress?.categories.length ?? 0) + (overall ? 1 : 0),
      },
      cards: { spent: cardSpent, count: cardsUsed },
      giving: { given: plan?.given ?? 0, remaining: plan?.givingRemaining ?? 0, target: plan?.givingTarget ?? 0 },
      reimbursements: { total: sum(waiting) + sum(owedSplits), count: waiting.length + owedSplits.length },
      savings: { saved: openPlans.reduce((s, p) => s + planProgress(p, expenses, today).saved, 0), count: openPlans.length },
    }
  }, [expenses, incomes, loans, categories, accounts, budgets, planItems, settings, plans, splits, splitEvents])
}
