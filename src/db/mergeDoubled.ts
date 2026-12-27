import { supabase } from '../lib/supabaseClient'
import { doubledPairs } from '../lib/doubledCategories'
import { rowToBudgetItem, rowToCategory, type BudgetItemRow, type CategoryRow } from './schema'

/**
 * Puts right an account whose starting categories were added twice. Everything in the second copy (expenses, plan
 * lines, sub-categories) moves to the first, and the emptied copy is archived. Nothing is deleted. Each copy is
 * archived last, so if the connection drops half way, the next open carries on.
 */
export async function mergeDoubledCategories() {
  const [cats, limits, items] = await Promise.all([
    supabase.from('categories').select('*'),
    supabase.from('budgets').select('id, category_id'),
    supabase.from('budget_items').select('*'),
  ])
  const failed = cats.error ?? limits.error ?? items.error
  if (failed) throw failed

  const limited = new Set(((limits.data ?? []) as { category_id: string | null }[]).flatMap((b) => (b.category_id ? [b.category_id] : [])))
  const pairs = doubledPairs(((cats.data ?? []) as CategoryRow[]).map(rowToCategory), limited)
  if (pairs.length === 0) return 0
  const to = new Map(pairs.map((p) => [p.drop, p.keep]))

  for (const row of (items.data ?? []) as BudgetItemRow[]) {
    const before = rowToBudgetItem(row).categoryIds
    const after = [...new Set(before.map((id) => to.get(id) ?? id))]
    if (!before.some((id) => to.has(id))) continue
    const { error } = await supabase.from('budget_items').update({ category_id: after[0], category_ids: after }).eq('id', row.id)
    if (error) throw error
  }
  for (const { keep, drop } of pairs) {
    const moved = await supabase.from('expenses').update({ category_id: keep }).eq('category_id', drop)
    if (moved.error) throw moved.error
    const inside = await supabase.from('categories').update({ parent_id: keep }).eq('parent_id', drop)
    if (inside.error) throw inside.error
    const done = await supabase.from('categories').update({ archived: true }).eq('id', drop)
    if (done.error) throw done.error
  }
  return pairs.length
}
