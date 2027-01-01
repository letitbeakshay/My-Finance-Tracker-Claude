import { addMonths, format, parseISO } from 'date-fns'
import { buildSchedule } from './loanMath'
import type { Category, Expense, Installment, Loan, PaymentAccount, PaymentMethod } from '../types'

/** One loan's line under "Loan payments" on Home: the EMI to pay now, or the one already paid this month. */
export interface LoanDue {
  loan: Loan
  row: Installment
  paid: boolean
  /** Its month has passed. */
  late: boolean
  /** How many EMIs are waiting, when more than this one. */
  waiting: number
  /** The expense Home added when it was ticked. */
  expense?: Expense
  /** Not ticked yet, but an expense for it is already there (typed in by hand), so it should not be added twice. */
  already?: Expense
}

/** The expense for one EMI always has the same id, so ticking twice (or on two devices) can never add it twice. */
export const emiExpenseId = (loanId: string, n: number) => `emi:${loanId}:${n}`

const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The category a loan's EMIs go under: the one used last time, else the one named after the loan. */
export function loanCategoryId(loan: Loan, categories: Category[], expenses: Expense[]): string | undefined {
  const live = categories.filter((c) => !c.archived)
  const last = expenses.filter((e) => e.id.startsWith(`emi:${loan.id}:`)).sort((a, b) => b.createdAt - a.createdAt)[0]
  if (last && live.some((c) => c.id === last.categoryId)) return last.categoryId
  const named = live.filter((c) => same(c.name, loan.name))
  return (named.find((c) => c.parentId) ?? named[0])?.id
}

/** This month's loan payments (and any missed before), one line per loan: what is still to pay first, by date. */
export function loanDues(loans: Loan[], expenses: Expense[], categories: Category[], today: Date): LoanDue[] {
  const month = format(today, 'yyyy-MM')
  const byId = new Map(expenses.map((e) => [e.id, e]))
  const out: LoanDue[] = []
  for (const loan of loans) {
    if (loan.kind !== 'borrowed') continue
    const rows = buildSchedule(loan)
    const unpaid = loan.closed ? [] : rows.filter((r) => !r.paid && (!r.date || r.date.slice(0, 7) <= month))
    // With no due date saved, only the next one can be this month's.
    const row = unpaid[0]
    if (row) {
      const inMonth = row.date?.slice(0, 7) ?? month
      const categoryId = loanCategoryId(loan, categories, expenses)
      const already =
        byId.get(emiExpenseId(loan.id, row.n)) ??
        expenses.find((e) => !e.id.startsWith('emi:') && e.date.slice(0, 7) === inMonth && (e.categoryId === categoryId || (!!e.notes && same(e.notes, loan.name))))
      out.push({ loan, row, paid: false, late: inMonth < month, waiting: row.date ? unpaid.length : 1, already })
      continue
    }
    // Paid: this month's EMI, or the last one ticked this month.
    const done = rows.filter((r) => r.paid && (r.date?.slice(0, 7) === month || byId.get(emiExpenseId(loan.id, r.n))?.date.slice(0, 7) === month)).at(-1)
    if (!done) continue
    const expense = byId.get(emiExpenseId(loan.id, done.n))
    // A loan finished long ago has nothing to show; one finished by this month's tick does.
    if (loan.closed && !expense) continue
    out.push({ loan, row: done, paid: true, late: false, waiting: 0, expense })
  }
  return out.sort((a, b) => Number(a.paid) - Number(b.paid) || (a.row.date ?? '9').localeCompare(b.row.date ?? '9'))
}

/** The schedule after ticking one EMI. A loan with no due dates gets them from the day it was paid, so next month's shows. */
export function tickInstallment(rows: Installment[], n: number, paidOn: string): Installment[] {
  const dated = rows.some((r) => r.date)
  return rows.map((r) => ({
    ...r,
    paid: r.n === n ? true : r.paid,
    date: dated ? r.date : ymd(addMonths(parseISO(paidOn), r.n - n)),
  }))
}

/** What the payment form starts with. */
export function dueDefaults(due: LoanDue, accounts: PaymentAccount[], expenses: Expense[], today: Date) {
  const live = accounts.filter((a) => !a.archived)
  const last = expenses.filter((e) => e.id.startsWith(`emi:${due.loan.id}:`)).sort((a, b) => b.createdAt - a.createdAt)[0]
  const banks = live.filter((a) => a.type === 'bank_account')
  const accountId = last ? (live.some((a) => a.id === last.accountId) ? last.accountId! : '') : banks.length === 1 ? banks[0].id : ''
  return {
    amount: String(due.row.emi),
    // One missed before was most likely paid then and not ticked; the date can be changed.
    date: due.late && due.row.date ? due.row.date : ymd(today),
    accountId,
    addExpense: !due.already,
  }
}

/** How a payment from this account is recorded. */
export function methodFor(account: PaymentAccount | undefined): PaymentMethod {
  return !account ? 'cash' : account.type === 'bank_account' ? 'bank_transfer' : account.type
}

/** "Due 5 Jan", "Due 5 Dec, 2 waiting", "Paid 5 Jan". */
export function dueLine(due: LoanDue) {
  const of = (iso: string) => format(parseISO(iso), 'd MMM')
  if (due.paid) return due.expense ? `Paid ${of(due.expense.date)}` : 'Paid'
  const when = due.row.date ? `${due.late ? 'Was due' : 'Due'} ${of(due.row.date)}` : 'Due this month'
  return due.waiting > 1 ? `${when}, ${due.waiting} EMIs waiting` : when
}
