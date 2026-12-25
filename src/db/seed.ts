import { supabase } from '../lib/supabaseClient'
import { DEFAULT_PLAN } from '../lib/categoryPlan'
import { categoryPlanRepo } from './repository'
import { guessCurrency, setCurrency } from '../lib/currency'
import { cacheGet, cacheSet } from '../lib/localCache'

let seedPromise: Promise<void> | null = null

/**
 * First sign-in on a new account: create the settings row and the starting categories.
 * Idempotent and safe if the app opens twice (a second tab, React StrictMode).
 */
export function ensureSeeded() {
  if (!seedPromise) {
    seedPromise = seedOnce().catch((err) => {
      seedPromise = null
      throw err
    })
  }
  return seedPromise
}

/** This account was set up on this device before, so the app need not wait for the check (it still runs). */
export const seededBefore = (uid: string) => cacheGet(`seeded:${uid}`) === '1'

/** Checks the account is set up, and remembers on this device that it is. */
export function ensureSeededFor(uid: string) {
  return ensureSeeded().then(() => cacheSet(`seeded:${uid}`, '1'))
}

/** Forget the cached result, so the next person who signs in on this device is set up fresh. */
export function resetSeeding() {
  seedPromise = null
}

async function seedOnce() {
  const { data: settings, error } = await supabase.from('app_settings').select('onboarded_at, currency').eq('id', 'app').maybeSingle()
  if (error) throw error

  if (!settings) {
    // The settings row is the lock: only the tab that manages to create it sets up the categories.
    const code = guessCurrency()
    const { error: insertError } = await supabase.from('app_settings').insert({ id: 'app', currency: code, giving_seeded: true })
    if (insertError) {
      if (insertError.code === '23505') return
      throw insertError
    }
    setCurrency(code)
    await seedCategories()
    return
  }

  // Money is shown in the currency this person chose.
  setCurrency(settings.currency)

  // Setup was cut short before the person finished the welcome steps: finish it.
  if (!settings.onboarded_at) await seedCategories()
}

async function seedCategories() {
  const { count, error } = await supabase.from('categories').select('id', { count: 'exact', head: true })
  if (error) throw error
  if (!count) await categoryPlanRepo.apply([], DEFAULT_PLAN)
}
