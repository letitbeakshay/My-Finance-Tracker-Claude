/** Opens Splits with friends from anywhere: the list, a new split of an expense, or one split. */
export interface SplitTarget {
  expenseId?: string
  splitId?: string
}
type Listener = (target: SplitTarget) => void
const listeners = new Set<Listener>()

export function openSplits(target: SplitTarget = {}) {
  listeners.forEach((l) => l(target))
}

export function onOpenSplits(fn: Listener) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
