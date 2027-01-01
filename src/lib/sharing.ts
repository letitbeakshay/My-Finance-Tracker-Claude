import { supabase } from './supabaseClient'
import { findCurrency } from './currency'
import { fromBase64 } from './vaultCrypto'
import { openRow } from './vaultFetch'

/**
 * Sharing with a couple partner (both see each other's money, read-only) or an accountability partner
 * (they see everything of yours, read-only; one way). All of it goes through database functions that check who is asking;
 * the app's own screens keep reading only the signed-in person's data.
 */
export type ShareKind = 'couple' | 'accountability'

export interface SharePerson {
  id: string
  email: string
  name: string
}

export interface Share {
  id: number
  kind: ShareKind
  status: 'pending' | 'active'
  /** owner: you invited them. viewer: they share with you. invited: an invite waiting for you. */
  role: 'owner' | 'viewer' | 'invited'
  invite_email: string
  token: string | null
  link: string | null
  other: SharePerson | null
  created_at: string
}

export interface SharedSummary {
  person: SharePerson
  month: string
  currency: string | null
  giving_percent: number | null
  saving_percent: number | null
  income: number
  spent: number
  by_type: Partial<Record<'need' | 'want' | 'giving' | 'savings', number>>
  categories: { name: string; icon: string; total: number }[]
  plan: { name: string; amount: number; spent: number }[]
}

export interface SharedFull {
  person: SharePerson
  categories: { id: string; name: string; icon: string; parent_id: string | null }[]
  payment_accounts: { id: string; label: string }[]
  expenses: { id: string; amount: number; category_id: string; type: string; payment_method: string; account_id: string | null; notes: string | null; date: string }[]
  incomes: { id: string; amount: number; source: string; date: string }[]
  loans: { id: string; name: string; kind: string; principal: number; paid: number; emi: number | null; next_due_date: string | null; closed: boolean }[]
  savings_plans: { id: string; name: string; target: number | null; opening: number; monthly: number | null; closed: boolean }[]
}

export interface SharedRaw extends SharedFull {
  encrypted?: boolean
  shared_key?: string | null
  settings?: { id: string; currency: string | null; giving_percent: number | null; saving_percent: number | null } | null
  categories: (SharedFull['categories'][number] & { reimbursable?: boolean | null })[]
  budget_items?: { id: string; name: string; amount: number; category_id: string | null; category_ids: string[] | null; recurring: boolean; start_month: string | null; end_month: string | null; sort_order: number }[]
}

const SHARED_TABLES = ['categories', 'payment_accounts', 'expenses', 'incomes', 'loans', 'savings_plans', 'budget_items'] as const

/** Someone's shared records. If their account is encrypted, this device opens them with their key, which the server gives only to people they share with. */
async function loadShared(owner: string): Promise<SharedRaw> {
  const data = await inTime(call<SharedRaw | null>('shared_full', { p_owner: owner }))
  if (!data?.person) throw new Error('Nothing is shared with you here any more.')
  if (!data.encrypted) return data
  if (!data.shared_key) throw new Error('Could not open this. Please try again.')
  const key = fromBase64(data.shared_key)
  const out = { ...data } as unknown as Record<string, unknown>
  for (const t of SHARED_TABLES) out[t] = ((data[t] ?? []) as unknown as Record<string, unknown>[]).map((r) => openRow(key, t, r))
  if (data.settings) out.settings = openRow(key, 'app_settings', data.settings as unknown as Record<string, unknown>)
  return out as unknown as SharedRaw
}

/** The month's totals and plan, worked out here because the server cannot read the amounts. */
export function sharedMonth(d: SharedRaw, month: string): SharedSummary {
  const cats = new Map(d.categories.map((c) => [c.id, c]))
  const top = (id: string) => cats.get(cats.get(id)?.parent_id ?? '') ?? cats.get(id)
  // Spending that someone else pays back is not their own.
  const own = d.expenses.filter((e) => e.date.startsWith(month) && !cats.get(e.category_id)?.reimbursable && !top(e.category_id)?.reimbursable)
  const add = (rows: { amount: number }[]) => rows.reduce((s, r) => s + Number(r.amount), 0)
  const by_type: Record<string, number> = {}
  const totals = new Map<string, { name: string; icon: string; total: number }>()
  for (const e of own) {
    by_type[e.type] = (by_type[e.type] ?? 0) + Number(e.amount)
    const c = top(e.category_id)
    if (!c) continue
    const t = totals.get(c.id) ?? { name: c.name, icon: c.icon, total: 0 }
    t.total += Number(e.amount)
    totals.set(c.id, t)
  }
  const plan = (d.budget_items ?? [])
    .filter((b) => (b.recurring ? (!b.start_month || b.start_month <= month) && (!b.end_month || b.end_month >= month) : b.start_month === month))
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((b) => ({
      name: b.name,
      amount: Number(b.amount),
      spent: add(own.filter((e) => (b.category_ids ?? []).some((id) => id === e.category_id || id === cats.get(e.category_id)?.parent_id))),
    }))
  return {
    person: d.person,
    month,
    currency: d.settings?.currency ?? null,
    giving_percent: d.settings?.giving_percent ?? null,
    saving_percent: d.settings?.saving_percent ?? null,
    income: add(d.incomes.filter((i) => i.date.startsWith(month) && !i.source.trim().toLowerCase().startsWith('reimbursement'))),
    spent: add(own),
    by_type,
    categories: [...totals.values()].sort((a, b) => b.total - a.total),
    plan,
  }
}

const PATIENCE_MS = 20_000
/** For loading only: on a weak phone connection a request can hang for ever, so give up and say so. */
function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('This is taking too long. Check your connection and try again.')), PATIENCE_MS)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error && /fetch|network|load failed/i.test(error.message)) throw new Error('Could not connect. Check your internet and try again.')
  if (error) throw new Error(error.message || 'Something went wrong. Please try again.')
  return data as T
}

const changed = new Set<() => void>()
/** Called after an invite is made, answered or stopped here, so lists and the bell load again. */
export function onSharingChange(fn: () => void) {
  changed.add(fn)
  return () => {
    changed.delete(fn)
  }
}
async function change<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const out = await call<T>(fn, args)
  changed.forEach((f) => f())
  return out
}

export interface InviteInfo {
  kind: ShareKind
  status: string
  from: SharePerson
  for_me: boolean
  invite_email: string
}

/** What accepting means, in one or two sentences. */
export const inviteMeaning = (i: InviteInfo) =>
  i.kind === 'couple'
    ? 'You will both see each other’s money, read-only: expenses, plan, loans and savings. Neither of you can change the other’s data.'
    : `You will see ${i.from.name}’s money, read-only, so you can encourage them. You cannot change anything.`

export const sharing = {
  list: (): Promise<Share[]> => inTime(call<Share[]>('my_shares')),
  invite: (email: string, kind: ShareKind) => change<{ id: number; status: 'sent' | 'saved'; link: string }>('invite_share', { p_email: email, p_kind: kind }),
  inviteInfo: (token: string) => call<InviteInfo | null>('share_invite_info', { p_token: token }),
  /** Only after the box for the Terms of Use and Privacy Policy is ticked; the database checks that too. */
  accept: (token: string) => change<ShareKind>('accept_invite', { p_token: token, p_agree: true }),
  /** Says no to an invite; the person who sent it is told. */
  decline: async (token: string) => {
    const s = (await sharing.list()).find((x) => x.token === token)
    if (s) await sharing.remove(s.id)
  },
  /** Lets someone who shares with you as accountability partner see your money too. */
  shareBack: (owner: string) => change<void>('share_back', { p_owner: owner }),
  remove: (id: number) => change<void>('remove_share', { p_id: id }),
  /** Everything someone shares with you; `sharedMonth` turns it into one month. */
  open: loadShared,
}

// ---- an invite link opened before signing in is remembered until it is dealt with ----
const INVITE_KEY = 'fp_share_invite'

/** Reads ?invite=… from the address (and tidies it away), or a remembered one. */
export function takeInviteToken(): string | null {
  const url = new URL(location.href)
  const fromUrl = url.searchParams.get('invite')
  if (fromUrl) {
    try {
      localStorage.setItem(INVITE_KEY, fromUrl)
    } catch {
      /* private mode: still works for this visit */
    }
    url.searchParams.delete('invite')
    history.replaceState(null, '', url.pathname + url.search + url.hash)
    return fromUrl
  }
  try {
    return localStorage.getItem(INVITE_KEY)
  } catch {
    return null
  }
}

export function forgetInviteToken() {
  try {
    localStorage.removeItem(INVITE_KEY)
  } catch {
    /* ignore */
  }
}

// ---- invites waiting for this person are offered once when the app opens; after "Not now" they stay under Partner ----
const LATER_KEY = 'fp_invites_later'

function invitesPutOff(): string[] {
  try {
    return JSON.parse(localStorage.getItem(LATER_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

export function putOffInvite(token: string) {
  try {
    localStorage.setItem(LATER_KEY, JSON.stringify([...new Set([...invitesPutOff(), token])].slice(-20)))
  } catch {
    /* ignore */
  }
}

/** The newest invite waiting for this person that they have not put off. */
export async function waitingInvite(): Promise<string | null> {
  const later = invitesPutOff()
  return (await sharing.list()).find((s) => s.role === 'invited' && s.token && !later.includes(s.token))?.token ?? null
}

/** True when this accountability partner also lets the other side see their money. */
export const sharedBothWays = (list: Share[], s: Share) =>
  list.some((x) => x.kind === 'accountability' && x.status === 'active' && x.role !== s.role && x.role !== 'invited' && x.other?.id === s.other?.id)

/** The people whose money you can open. In a couple both can, whoever sent the invite. */
export const canView = (s: Share) => s.status === 'active' && (s.role === 'viewer' || s.kind === 'couple')

export const KIND_LABEL: Record<ShareKind, string> = {
  couple: 'Couple',
  accountability: 'Accountability partner',
}

/** Money in the other person's own currency (it can differ from yours). */
export function formatIn(code: string | null | undefined, amount: number) {
  const c = findCurrency(code)
  const digits = c.wholeUnits ? 0 : 2
  const n = Math.abs(amount).toLocaleString(c.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return `${amount < 0 ? '−' : ''}${c.symbol}${n}`
}
