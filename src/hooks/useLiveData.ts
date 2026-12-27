import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { onVaultClosed, vaultUser } from '../lib/vault'
import { getDataKey } from '../lib/vaultFetch'
import { cacheRows, cachedRows } from '../lib/localCache'
import { supabase } from '../lib/supabaseClient'
import { IS_DEMO } from '../lib/env'
import { effectiveBudgets } from '../lib/budgets'
import { appliesInMonth, monthKey } from '../lib/planMonth'
import type { AppSettings, Budget, BudgetItem, SavingsPlan, Category, Expense, Income, Loan, PaymentAccount, Reflection } from '../types'
import {
  rowToBudget,
  rowToBudgetItem,
  rowToCategory,
  rowToExpense,
  rowToIncome,
  rowToLoan,
  rowToSavingsPlan,
  type SavingsPlanRow,
  rowToReflection,
  rowToPaymentAccount,
  type AppSettingsRow,
  type BudgetItemRow,
  type BudgetRow,
  type CategoryRow,
  type ExpenseRow,
  type IncomeRow,
  type LoanRow,
  type ReflectionRow,
  type PaymentAccountRow,
} from '../db/schema'

import { loadDemoTables } from '../dev/loadDemo'
import type { Split, SplitEvent } from '../lib/splits'

/** Dev server only: `?demo` swaps in sample data (see src/dev/demoData.ts). */
const SHOW_DEMO = IS_DEMO


type Query<Row> = (q: ReturnType<typeof supabase.from>) => PromiseLike<{ data: Row[] | null; error: unknown }>

/** One shared copy of a table's rows for every screen that shows it. */
interface Entry {
  rows?: unknown[]
  listeners: Set<() => void>
  channel?: ReturnType<typeof supabase.channel>
  /** Waits a moment after the last screen lets go, so moving between screens does not reload. */
  idle?: ReturnType<typeof setTimeout>
  seq: number
}
const entries = new Map<string, Entry>()
// Someone signed out: nothing of theirs stays in memory.
onVaultClosed(() => {
  for (const e of entries.values()) {
    if (e.channel) supabase.removeChannel(e.channel)
    if (e.idle) clearTimeout(e.idle)
  }
  entries.clear()
})

async function load<Row>(id: string, name: string, e: Entry, table: string, query: Query<Row>, uid: string) {
  const seq = ++e.seq
  if (SHOW_DEMO) {
    const DEMO_TABLES = await loadDemoTables()
    e.rows = (DEMO_TABLES[table] as unknown[] | undefined) ?? e.rows
  } else {
    const { data: rows, error } = await query(supabase.from(table))
    if (seq !== e.seq || entries.get(id) !== e) return
    if (error) {
      console.error(`Failed to load ${table}`, error)
      // Keep what is already shown (from this device's copy) rather than emptying the screen.
      e.rows ??= []
    } else {
      e.rows = rows ?? []
      const key = getDataKey()
      if (key) cacheRows(key, `t:${uid}:${name}`, e.rows)
    }
  }
  e.listeners.forEach((l) => l())
}

/**
 * A table's rows, live. Shown at once from this device's locked copy when there is one, then fetched fresh, then
 * refetched whenever Supabase's realtime channel reports a change. All screens asking for the same rows share
 * one copy, one request and one channel.
 */
function useSupabaseTable<Row, T>(name: string, table: string, mapRow: (row: Row) => T, query: Query<Row>) {
  const uid = SHOW_DEMO ? 'demo' : (vaultUser() ?? '')
  const id = `${uid}:${name}`
  const queryRef = useRef(query)
  useEffect(() => {
    queryRef.current = query
  })

  const entry = useMemo(() => {
    let e = entries.get(id)
    if (!e) {
      e = { listeners: new Set(), seq: 0 }
      const key = getDataKey()
      if (!SHOW_DEMO && key && uid) e.rows = cachedRows(key, `t:${uid}:${name}`) ?? undefined
      entries.set(id, e)
    }
    return e
  }, [id, uid, name])

  const subscribe = useCallback(
    (listener: () => void) => {
      const e = entry
      e.listeners.add(listener)
      if (e.idle) {
        clearTimeout(e.idle)
        e.idle = undefined
      }
      if (!e.channel) {
        const reload = () => void load(id, name, e, table, (q) => queryRef.current(q), uid)
        reload()
        if (!SHOW_DEMO) {
          // Channel names must be unique per subscriber, so each table's channel gets its own.
          e.channel = supabase
            .channel(`${table}-changes-${Math.random().toString(36).slice(2)}`)
            .on('postgres_changes', { event: '*', schema: 'public', table }, reload)
            .subscribe()
        } else e.channel = {} as ReturnType<typeof supabase.channel>
      }
      return () => {
        e.listeners.delete(listener)
        if (e.listeners.size === 0) {
          e.idle = setTimeout(() => {
            if (e.listeners.size > 0) return
            if (e.channel && !SHOW_DEMO) supabase.removeChannel(e.channel)
            e.channel = undefined
          }, 30_000)
        }
      }
    },
    [entry, id, name, table, uid],
  )
  const rows = useSyncExternalStore(subscribe, () => entry.rows, () => entry.rows)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => rows?.map((r) => mapRow(r as Row)), [rows])
}

export function useExpenses() {
  return useSupabaseTable<ExpenseRow, Expense>('expenses', 'expenses', rowToExpense, (q) =>
    q.select('*').order('date', { ascending: false }),
  )
}

export function useIncomes() {
  return useSupabaseTable<IncomeRow, Income>('incomes', 'incomes', rowToIncome, (q) =>
    q.select('*').order('date', { ascending: false }),
  )
}

export function useLoans() {
  return useSupabaseTable<LoanRow, Loan>('loans', 'loans', rowToLoan, (q) =>
    q.select('*').order('created_at', { ascending: false }),
  )
}

export function useReflections() {
  return useSupabaseTable<ReflectionRow, Reflection>('reflections', 'reflections', rowToReflection, (q) =>
    q.select('*'),
  )
}

export function useBudgets() {
  return useSupabaseTable<BudgetRow, Budget>('budgets', 'budgets', rowToBudget, (q) => q.select('*'))
}

/** Category limits including those that come from the monthly plan. Undefined until loaded. */
export function useEffectiveBudgets(month: Date = new Date()) {
  const budgets = useBudgets()
  const items = useBudgetItems()
  const key = monthKey(month)
  // Only the plan lines that apply in that month give category limits.
  return useMemo(
    () => (budgets ? effectiveBudgets(budgets, (items ?? []).filter((i) => appliesInMonth(i, key))) : undefined),
    [budgets, items, key],
  )
}

export function useBudgetItems() {
  return useSupabaseTable<BudgetItemRow, BudgetItem>('budget_items', 'budget_items', rowToBudgetItem, (q) =>
    q.select('*').order('sort_order', { ascending: true }),
  )
}

export function useCategories() {
  return useSupabaseTable<CategoryRow, Category>('categories', 'categories', rowToCategory, (q) =>
    q.select('*').eq('archived', false).order('sort_order', { ascending: true }),
  )
}

export function useAllCategories() {
  return useSupabaseTable<CategoryRow, Category>('categories:all', 'categories', rowToCategory, (q) =>
    q.select('*').order('sort_order', { ascending: true }),
  )
}

export function usePaymentAccounts() {
  return useSupabaseTable<PaymentAccountRow, PaymentAccount>(
    'payment_accounts',
    'payment_accounts',
    rowToPaymentAccount,
    (q) => q.select('*').eq('archived', false).order('sort_order', { ascending: true }),
  )
}

export function useAllPaymentAccounts() {
  return useSupabaseTable<PaymentAccountRow, PaymentAccount>(
    'payment_accounts:all',
    'payment_accounts',
    rowToPaymentAccount,
    (q) => q.select('*').order('sort_order', { ascending: true }),
  )
}

export function useSettings() {
  const rows = useSupabaseTable<AppSettingsRow, AppSettings>('app_settings', 'app_settings', (row) => ({
    id: 'app',
    currency: row.currency,
    onboardedAt: row.onboarded_at ? new Date(row.onboarded_at).getTime() : undefined,
    givingPercent: Number(row.giving_percent ?? 10),
    savingPercent: Number(row.saving_percent ?? 10),
    pauseThreshold: Number(row.pause_threshold ?? 2000),
    photo: row.photo ?? undefined,
  }), (q) => q.select('*').eq('id', 'app'))
  return rows?.[0]
}

export function useSavingsPlans() {
  return useSupabaseTable<SavingsPlanRow, SavingsPlan>('savings_plans', 'savings_plans', rowToSavingsPlan, (q) =>
    q.select('*').order('sort_order', { ascending: true }),
  )
}

/** Splits with friends, newest first (src/lib/splits.ts). */
export function useSplits() {
  return useSupabaseTable<{ data: Split | null }, Split | null>('splits', 'splits', (row) => row.data, (q) =>
    q.select('*').order('created_at', { ascending: false }),
  )
}

/** What has happened on your splits: opened, says paid, received. Grouped by split, oldest first. */
export function useSplitEvents() {
  const rows = useSupabaseTable<SplitEventRow, SplitEvent>('split_events', 'split_events', (r) => ({
    id: r.id, splitId: r.split_id, person: r.person, kind: r.kind, byUser: r.by_user, enc: r.enc, createdAt: r.created_at,
  }), (q) => q.select('*').order('id', { ascending: true }))
  return useMemo(() => {
    if (!rows) return undefined
    const by = new Map<string, SplitEvent[]>()
    for (const e of rows) by.set(e.splitId, [...(by.get(e.splitId) ?? []), e])
    return by
  }, [rows])
}

interface SplitEventRow { id: number; split_id: string; person: string; kind: SplitEvent['kind']; by_user: string | null; enc: string | null; created_at: string }
