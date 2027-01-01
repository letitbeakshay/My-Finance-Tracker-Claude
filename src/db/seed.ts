import { supabase } from '../lib/supabaseClient'
import { DEFAULT_PLAN } from '../lib/categoryPlan'
import { categoryPlanRepo } from './repository'
import { mergeDoubledCategories } from './mergeDoubled'
import { setCurrency, START_CURRENCY } from '../lib/currency'
import { fingerprint } from '../lib/vaultCrypto'
import { getDataKey } from '../lib/vaultFetch'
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
  return ensureSeeded().then(() => {
    cacheSet(`seeded:${uid}`, '1')
    // Categories doubled by an older version (a double set-up, or repeated taps on Save) are put right, without holding up the app.
    if (cacheGet(`merged2:${uid}`) !== '1')
      mergeDoubledCategories()
        .then(() => cacheSet(`merged2:${uid}`, '1'))
        .catch((err) => console.warn('Could not tidy up double categories', err))
  })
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
    const code = START_CURRENCY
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
  if (count) return
  // Two opens at the same moment (a second tab, or the Home Screen app next to Safari) can both get here. The ids
  // are the same for both, so the database keeps one of each instead of two.
  const base = accountSeed()
  let n = 0
  await categoryPlanRepo.apply([], DEFAULT_PLAN, () => `start-${base}-${++n}`)
}

/** A fixed piece of text for this account that does not give away who it is. */
function accountSeed() {
  const key = getDataKey()
  if (!key) throw new Error('Your data is locked. Please reopen the app.')
  return fingerprint(key, 'starting-categories')
}
