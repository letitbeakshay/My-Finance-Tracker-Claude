import {
  addDays,
  addMonths,
  differenceInCalendarMonths,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  format,
  isSameMonth,
  isSameYear,
  min as minDate,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
} from 'date-fns'
import type { Expense } from '../types'

/**
 * The numbers behind the spending explorer on Insights (both apps): a time range, its bars, a running total
 * line, and the spending grouped by category, by what paid for it, or one by one.
 */

export type Period = '1W' | '1M' | '6M' | '1Y' | 'MAX'
export const PERIODS: Period[] = ['1W', '1M', '6M', '1Y', 'MAX']
export const PERIOD_LABEL: Record<Period, string> = { '1W': '1W', '1M': '1M', '6M': '6M', '1Y': '1Y', MAX: 'Max' }
/** How the comparison line is described: “₹500 more than last month”. */
export const BEFORE_LABEL: Record<Period, string> = { '1W': 'the week before', '1M': 'last month', '6M': 'the 6 months before', '1Y': 'the year before', MAX: '' }

export interface Bucket {
  label: string
  start: Date
  end: Date
  total: number
  /** Not reached yet (later in the current month or year). */
  future: boolean
}

export interface Range {
  start: Date
  end: Date
  label: string
  unit: 'day' | 'week' | 'month' | 'year'
}

const day = (e: Expense) => parseISO(e.date)
const within = (e: Expense, start: Date, end: Date) => {
  const d = day(e)
  return d >= start && d <= end
}
const total = (list: Expense[]) => list.reduce((s, e) => s + e.amount, 0)

/** The dates a period covers, ending with the chosen month (or today, in the current month). */
export function periodRange(period: Period, month: Date, expenses: Expense[], today = new Date()): Range {
  const current = isSameMonth(month, today) && isSameYear(month, today)
  const last = current ? endOfDay(today) : endOfMonth(month)
  switch (period) {
    case '1W': {
      const start = startOfDay(subDays(last, 6))
      return { start, end: last, unit: 'day', label: current ? 'Last 7 days' : `${format(start, 'd MMM')} – ${format(last, 'd MMM')}` }
    }
    case '1M':
      return { start: startOfMonth(month), end: endOfMonth(month), unit: 'week', label: current ? 'This month' : format(month, 'MMMM yyyy') }
    case '6M': {
      const start = startOfMonth(subMonths(month, 5))
      return { start, end: endOfMonth(month), unit: 'month', label: `${format(start, 'MMM')} – ${format(month, 'MMM yyyy')}` }
    }
    case '1Y': {
      const start = startOfMonth(subMonths(month, 11))
      return { start, end: endOfMonth(month), unit: 'month', label: current ? 'Last 12 months' : `${format(start, 'MMM yyyy')} – ${format(month, 'MMM yyyy')}` }
    }
    case 'MAX': {
      const first = expenses.length ? minDate(expenses.map(day)) : startOfMonth(month)
      const start = startOfMonth(first)
      const months = differenceInCalendarMonths(month, start) + 1
      return { start: months > 24 ? startOfYear(start) : start, end: endOfMonth(month), unit: months > 24 ? 'year' : 'month', label: 'All time' }
    }
  }
}

/** The bars: days for a week, 7-day stretches for a month (1–7, 8–14 …), months, or years. */
export function buckets(expenses: Expense[], range: Range, today = new Date()): Bucket[] {
  const out: Bucket[] = []
  const push = (label: string, start: Date, end: Date) =>
    out.push({ label, start, end, total: total(expenses.filter((e) => within(e, start, end))), future: start > today })
  if (range.unit === 'day') {
    for (const d of eachDayOfInterval({ start: range.start, end: range.end })) push(format(d, 'EEEEE'), startOfDay(d), endOfDay(d))
  } else if (range.unit === 'week') {
    for (let s = range.start; s <= range.end; s = addDays(s, 7)) {
      const e = minDate([endOfDay(addDays(s, 6)), range.end])
      push(`${format(s, 'd')}–${format(e, 'd')}`, s, e)
    }
  } else if (range.unit === 'month') {
    const many = differenceInCalendarMonths(range.end, range.start) >= 12
    for (let s = range.start; s <= range.end; s = addMonths(s, 1)) push(format(s, many ? 'MMMMM' : 'MMM'), s, endOfMonth(s))
  } else {
    for (let y = range.start.getFullYear(); y <= range.end.getFullYear(); y++) {
      const s = new Date(y, 0, 1)
      push(String(y), s < range.start ? range.start : s, minDate([new Date(y, 11, 31, 23, 59, 59), range.end]))
    }
  }
  return out
}

/**
 * The average of the bars reached so far (a half-finished week still counts as one), starting from the first
 * bar with any spending, so months before someone began using the app do not pull it down.
 */
export function average(bars: Bucket[]) {
  const first = bars.findIndex((b) => b.total > 0)
  const reached = first < 0 ? [] : bars.slice(first).filter((b) => !b.future)
  return reached.length ? reached.reduce((s, b) => s + b.total, 0) / reached.length : 0
}

/**
 * A running total through the range, with the same stretch just before it for comparison
 * (daily points for a week or month, monthly points otherwise).
 */
export function runningTotals(expenses: Expense[], range: Range, today = new Date()) {
  const daily = range.unit === 'day' || range.unit === 'week'
  const steps: { start: Date; end: Date }[] = []
  if (daily) for (const d of eachDayOfInterval({ start: range.start, end: range.end })) steps.push({ start: startOfDay(d), end: endOfDay(d) })
  else for (let s = range.start; s <= range.end; s = addMonths(s, 1)) steps.push({ start: s, end: endOfMonth(s) })

  const shift = (d: Date) => (daily ? subDays(d, steps.length) : subMonths(d, steps.length))
  let now = 0
  let before = 0
  const current: (number | null)[] = []
  const previous: number[] = []
  for (const s of steps) {
    before += total(expenses.filter((e) => within(e, shift(s.start), shift(s.end))))
    previous.push(before)
    if (s.start > today) current.push(null)
    else {
      now += total(expenses.filter((e) => within(e, s.start, s.end)))
      current.push(now)
    }
  }
  const reached = current.filter((v): v is number => v !== null).length
  return {
    current,
    previous,
    /** Spent so far, and what had been spent by the same point in the stretch before. */
    now,
    beforeAtSamePoint: reached ? previous[reached - 1] : 0,
    startLabel: format(range.start, daily ? 'd MMM' : 'MMM'),
    endLabel: format(range.end, daily ? 'd MMM' : 'MMM'),
  }
}

export type GroupBy = 'category' | 'account' | 'transaction'

export interface GroupRow {
  key: string
  amount: number
  count: number
  pct: number
}

/** Spending grouped by top-level category or by what paid for it, largest first. */
export function groupRows(expenses: Expense[], keyOf: (e: Expense) => string): GroupRow[] {
  const all = total(expenses)
  const map = new Map<string, { amount: number; count: number }>()
  for (const e of expenses) {
    const k = keyOf(e)
    const g = map.get(k) ?? { amount: 0, count: 0 }
    g.amount += e.amount
    g.count += 1
    map.set(k, g)
  }
  return [...map.entries()]
    .map(([key, g]) => ({ key, ...g, pct: all ? Math.round((g.amount / all) * 100) : 0 }))
    .sort((a, b) => b.amount - a.amount)
}

/** The key for “Paid with”: the account when one was picked, otherwise the payment method. */
export const paidWithKey = (e: Expense) => (e.accountId ? `a:${e.accountId}` : `m:${e.paymentMethod}`)

/** Transactions grouped by day, newest first, with each day's total. */
export function byDay(expenses: Expense[]) {
  const map = new Map<string, Expense[]>()
  for (const e of [...expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)) {
    const list = map.get(e.date) ?? []
    list.push(e)
    map.set(e.date, list)
  }
  return [...map.entries()].map(([date, items]) => ({ date, label: format(parseISO(date), 'd MMMM yyyy'), total: total(items), items }))
}

/** Only the spending inside a range. */
export const inRange = (expenses: Expense[], range: Range) => expenses.filter((e) => within(e, range.start, range.end))
