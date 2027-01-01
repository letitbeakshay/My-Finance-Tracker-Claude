import { createClient } from '@supabase/supabase-js'
import type { FeedbackKind } from '../lib/feedback'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../lib/env'

/* How long you stay signed in. "Keep me signed in" is on unless you turned it off, and your choice is remembered. */
const SESSION = 'fp_admin'
const KEEP = 'fp_admin_keep'
const UNTIL = 'fp_admin_until'
const YEAR = 365 * 24 * 60 * 60 * 1000

export const keepSignedIn = () => localStorage.getItem(KEEP) !== 'no'

/** Called as you sign in: the 365 days count from now. */
export function setKeepSignedIn(keep: boolean) {
  localStorage.setItem(KEEP, keep ? 'yes' : 'no')
  if (keep) localStorage.setItem(UNTIL, String(Date.now() + YEAR))
  else localStorage.removeItem(UNTIL)
}

/** Kept on this device for 365 days, or only until the tab is closed. */
const storage = {
  getItem: (key: string) => sessionStorage.getItem(key) ?? localStorage.getItem(key),
  setItem(key: string, value: string) {
    const [use, other] = keepSignedIn() ? [localStorage, sessionStorage] : [sessionStorage, localStorage]
    use.setItem(key, value)
    other.removeItem(key)
  },
  removeItem(key: string) {
    sessionStorage.removeItem(key)
    localStorage.removeItem(key)
  },
}

if (localStorage.getItem(SESSION)) {
  const until = Number(localStorage.getItem(UNTIL))
  // Signed in before this was kept: count from today.
  if (!until) localStorage.setItem(UNTIL, String(Date.now() + YEAR))
  else if (Date.now() > until) localStorage.removeItem(SESSION)
}

/** Signed in apart from the app, so opening the admin panel never changes who is signed in to the app on this device. */
export const auth = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
  auth: { storage, storageKey: SESSION, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})

export interface Me { admin: boolean; email: string; must_change: boolean }
export type Unit = 'day' | 'week' | 'month'
export interface Day { day: string; visits: number; joins: number; accounts: number; active: number; entries: number }
export interface Overview {
  members: number
  waitlist: number
  waitlist_confirmed: number
  active_today: number
  active_week: number
  active_month: number
  expenses: number
  incomes: number
  feedback_new: number
  codes_left: number
  visits_since: string | null
  /** What one entry of `days` covers. */
  unit?: Unit
  days: Day[]
}
export interface Code {
  code: string
  label: string | null
  uses: number
  max_uses: number
  expires_at: string | null
  created_at: string
  made_by: string | null
  for_email: string | null
  ref: string | null
  stopped: boolean
  used_by: string[]
}
export interface RefLink { slug: string; name: string; active: boolean; created_at: string; code: string | null; visits: number; joins: number; accounts: number }
export interface Waiting { id: number; email: string; created_at: string; confirmed: boolean; ref: string | null; code: string | null; joined: boolean }
export interface Person { email: string; name: string | null; created_at: string; member: boolean; admin: boolean; via: string | null; last_day: string | null; days_30: number }
export interface Feedback { id: number; kind: FeedbackKind; message: string; created_at: string; done: boolean; from: string | null; email: string | null; name: string | null }
export interface Happening { kind: 'account' | 'waitlist' | 'code' | 'link' | 'feedback'; at: string; who: string | null; detail: string | null }

export type TaskStatus = 'requested' | 'planned' | 'doing' | 'released'
export interface Task {
  id: number
  title: string
  details: string | null
  area: string | null
  status: TaskStatus
  released_on: string | null
  /** The note from a user it came from. */
  feedback_id: number | null
  created_at: string
  updated_at: string
  by: string | null
}
export type TaskDraft = Pick<Task, 'title' | 'status' | 'feedback_id'> & { id: number | null; details: string; area: string }

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await auth.rpc(fn, args)
  if (!error) return data as T
  if (/not_admin|change_password|JWT/i.test(error.message)) {
    // Signed out, or no longer allowed: start again from the top.
    location.reload()
  }
  throw new Error(/fetch|network/i.test(error.message) ? 'Could not reach the server. Check your internet and try again.' : error.message || 'Something went wrong. Please try again.')
}

export const api = {
  me: () => call<Me | null>('admin_me'),
  /** The last `days` days, or 0 for all time. */
  overview: (days: number) => call<Overview>('admin_overview', { p_days: days }),
  codes: () => call<Code[]>('admin_codes'),
  makeCodes: (count: number, label: string, uses: number, days: number | null) =>
    call<string[]>('admin_make_codes', { p_count: count, p_label: label, p_uses: uses, p_days: days }),
  stopCode: (code: string) => call<void>('admin_stop_code', { p_code: code }),
  links: () => call<RefLink[]>('admin_links'),
  makeLink: (name: string, slug: string, people: number | null) => call<string>('admin_make_link', { p_name: name, p_slug: slug, p_people: people }),
  setLink: (slug: string, active: boolean) => call<void>('admin_set_link', { p_slug: slug, p_active: active }),
  waiting: () => call<Waiting[]>('admin_waitlist'),
  inviteWaiting: (id: number) => call<string>('admin_invite_waiting', { p_id: id }),
  people: () => call<Person[]>('admin_people'),
  feedback: () => call<Feedback[]>('admin_feedback'),
  setFeedback: (id: number, done: boolean) => call<void>('admin_set_feedback', { p_id: id, p_done: done }),
  board: () => call<Task[]>('admin_board'),
  saveTask: (t: TaskDraft) => call<number>('admin_save_task', { p_id: t.id, p_title: t.title, p_details: t.details, p_area: t.area, p_status: t.status, p_feedback: t.feedback_id }),
  moveTask: (id: number, status: TaskStatus) => call<void>('admin_move_task', { p_id: id, p_status: status }),
  removeTask: (id: number, removed = true) => call<void>('admin_remove_task', { p_id: id, p_removed: removed }),
  activity: () => call<Happening[]>('admin_activity'),
}

const SITE = 'https://faithfulportion.site'
export const showCode = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c)
/** Opens sign-up with the code already filled in. */
export const joinUrl = (c: string) => `${SITE}/app/?join=${showCode(c)}`
export const refUrl = (slug: string) => `${SITE}/?ref=${slug}`
export const inviteMessage = (c: string) =>
  `You are invited to Faithful Portion, a simple way to track what you spend.\n\nCreate your account here:\n${joinUrl(c)}\n\nYour invite code: ${showCode(c)}`
