/** Opens Splits with friends from anywhere (Home, or "Split it" on an expense). */
type Listener = (expenseId?: string) => void
const listeners = new Set<Listener>()

export function openSplits(expenseId?: string) {
  listeners.forEach((l) => l(expenseId))
}

export function onOpenSplits(fn: Listener) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
