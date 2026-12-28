import type { Category } from '../types'

/** One category that exists twice: `drop` is the second copy, `keep` the one its records move to. */
export interface DoubledPair {
  keep: string
  drop: string
}

/** Starting categories are added all together, so many share one moment. */
const SETUP_SIZE = 20
/** Two set-ups this close together were one person opening the app twice at once. */
const SETUP_GAP = 10 * 60_000

/** The same name saved again within this time is one person tapping Save repeatedly while it was still saving. */
const TAP_GAP = 5_000

const norm = (s: string) => s.trim().toLowerCase()

/**
 * Finds the categories that were made twice by accident: by a double set-up (the copies come from two different
 * set-ups moments apart), or by tapping Save repeatedly (same name, same place, seconds apart). Two categories you
 * gave the same name yourself, at different times, are never touched.
 * Pairs are returned with groups first, then what is inside them.
 */
export function doubledPairs(categories: Category[], hasLimit: Set<string> = new Set()): DoubledPair[] {
  const byMoment = new Map<number, number>()
  for (const c of categories) byMoment.set(c.createdAt, (byMoment.get(c.createdAt) ?? 0) + 1)
  const setups = [...byMoment].filter(([, n]) => n >= SETUP_SIZE).map(([at]) => at).sort((a, b) => a - b)
  const doubled = new Set<number>()
  for (let i = 1; i < setups.length; i++)
    if (setups[i] - setups[i - 1] <= SETUP_GAP) {
      doubled.add(setups[i - 1])
      doubled.add(setups[i])
    }

  const active = categories.filter((c) => !c.archived)
  const ids = new Set(active.map((c) => c.id))
  const isTop = (c: Category) => !c.parentId || !ids.has(c.parentId)
  const pairs: DoubledPair[] = []
  const movedTo = new Map<string, string>()

  const pairUp = (list: Category[], place: (c: Category) => string) => {
    const groups = new Map<string, Category[]>()
    for (const c of list) {
      const k = `${place(c)}|${norm(c.name)}`
      groups.set(k, [...(groups.get(k) ?? []), c])
    }
    const sets = [...groups.values()].flatMap((same) => [
      same.filter((c) => doubled.has(c.createdAt)),
      ...tappedTogether(same.filter((c) => !doubled.has(c.createdAt))),
    ])
    for (const copies of sets) {
      if (copies.length < 2 || new Set(copies.map((c) => c.createdAt)).size !== copies.length) continue
      const limited = copies.filter((c) => hasLimit.has(c.id))
      // Both have a monthly limit of their own: which one you meant is not ours to guess.
      if (limited.length > 1) continue
      const keep = limited[0] ?? [...copies].sort((a, b) => a.createdAt - b.createdAt)[0]
      for (const c of copies)
        if (c !== keep) {
          pairs.push({ keep: keep.id, drop: c.id })
          movedTo.set(c.id, keep.id)
        }
    }
  }
  pairUp(active.filter(isTop), () => '')
  pairUp(active.filter((c) => !isTop(c)), (c) => movedTo.get(c.parentId!) ?? c.parentId!)
  return pairs
}

/** Splits categories of one name into runs saved within seconds of each other. */
function tappedTogether(same: Category[]) {
  const runs: Category[][] = []
  for (const c of [...same].sort((a, b) => a.createdAt - b.createdAt)) {
    const run = runs[runs.length - 1]
    if (run && c.createdAt - run[run.length - 1].createdAt <= TAP_GAP) run.push(c)
    else runs.push([c])
  }
  return runs
}
