/**
 * Split with friends: one bill shared with friends, who may not use the app.
 *
 * The split itself is one of your records: it is locked with your own key like everything else (splits.data,
 * see vaultFetch.ts). What a friend sees is a second, smaller copy locked with a key of its own. That key is only in
 * the link you send, after '#', which browsers never send to a server, so nobody but the people with the link
 * (not even us) can read it. Friends open the link without signing in, and sign in only to say they paid.
 */
import { lockJson, openJson } from './vaultCrypto'
import { supabase } from './supabaseClient'
import { IS_DEMO } from './env'

export type SplitMethod = 'equal' | 'exact' | 'percent' | 'shares'

export interface SplitPerson {
  id: string
  name: string
  /** For WhatsApp: digits with the country code, e.g. 919812345210. */
  phone?: string
  /** True for you, the owner of the split. */
  me?: boolean
  /** Exact amount, percent or number of shares, depending on the method. Unused for 'equal'. */
  value?: number
}

export interface Split {
  id: string
  /** The public link's id. */
  token: string
  /** The key in the link, base64url. Only ever inside your locked copy and the link itself. */
  key: string
  title: string
  place?: string
  date: string
  total: number
  /** The person (by id) who paid the bill. */
  paidBy: string
  method: SplitMethod
  people: SplitPerson[]
  expenseId?: string
  categoryId?: string
  createdAt: string
  /** People the link was shared with, by id, and when. */
  sharedAt?: Record<string, string>
}

export interface SplitEvent {
  id: number
  splitId: string
  person: string
  kind: 'opened' | 'paid' | 'received' | 'not_received'
  byUser: string | null
  enc: string | null
  createdAt: string
}

/** What a friend sees. */
export interface PublicSplit {
  v: 1
  owner: string
  title: string
  place?: string
  date: string
  total: number
  currency: string
  method: SplitMethod
  paidBy: string
  people: { id: string; name: string; share: number; me?: boolean }[]
}

export interface PaidNote {
  method: 'upi' | 'cash' | 'bank_transfer'
  note?: string
}

// ---------------------------------------------------------------------------------------------------------------
// Working out the shares

const round2 = (n: number) => Math.round(n * 100) / 100

/** True where people write 3,45 for three and forty-five hundredths, so their number keys have a comma. */
const COMMA_DECIMAL = (() => {
  try {
    return new Intl.NumberFormat().format(1.5).includes(',')
  } catch {
    return false
  }
})()

/** An amount as it is being typed: digits, one decimal point and two decimals. "3." stays "3."; "1,200" is 1200. */
export function typedAmount(text: string, commaDecimal = COMMA_DECIMAL) {
  const [whole, ...rest] = text.replace(/,/g, commaDecimal ? '.' : '').replace(/[^\d.]/g, '').split('.')
  return rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole
}

/** The number in a typed amount, or undefined while there is none yet ("" or "."). */
export function amountValue(text: string) {
  return /\d/.test(text) ? Number(text) : undefined
}

/**
 * Each person's share, in the order given. Rupees are kept whole where possible; any rounding left over goes to
 * the first people so the shares always add up to the bill exactly.
 */
export function computeShares(total: number, method: SplitMethod, people: SplitPerson[]): number[] {
  const n = people.length
  if (n === 0) return []
  if (method === 'exact') return people.map((p) => round2(p.value ?? 0))
  const weights =
    method === 'equal' ? people.map(() => 1) : people.map((p) => Math.max(0, p.value ?? (method === 'shares' ? 1 : 0)))
  const sum = weights.reduce((a, b) => a + b, 0)
  if (sum <= 0) return people.map(() => 0)
  const whole = Number.isInteger(total)
  const raw = weights.map((w) => (total * w) / sum)
  const base = raw.map((r) => (whole ? Math.floor(r) : Math.floor(r * 100) / 100))
  let left = round2(total - base.reduce((a, b) => a + b, 0))
  const step = whole ? 1 : 0.01
  for (let i = 0; left > 0.0001 && i < n * 2; i++) {
    const j = i % n
    if (weights[j] <= 0) continue
    base[j] = round2(base[j] + step)
    left = round2(left - step)
  }
  return base
}

/** What is wrong with the split as entered, or null when it adds up. */
export function splitProblem(total: number, method: SplitMethod, people: SplitPerson[]): string | null {
  if (!(total > 0)) return 'Enter the bill amount.'
  if (people.length < 2) return 'Add at least one person to split with.'
  if (method === 'exact') {
    const sum = round2(people.reduce((a, p) => a + (p.value ?? 0), 0))
    if (sum !== round2(total)) return `The amounts add up to ${sum}, not ${total}.`
  }
  if (method === 'percent') {
    const sum = round2(people.reduce((a, p) => a + (p.value ?? 0), 0))
    if (sum !== 100) return `The percents add up to ${sum}%, not 100%.`
  }
  if (method === 'shares' && people.every((p) => !(p.value ?? 1))) return 'Give at least one person a share.'
  return null
}

export const methodLabel: Record<SplitMethod, string> = { equal: 'Equally', exact: 'Exact', percent: 'Percent', shares: 'Shares' }

// ---------------------------------------------------------------------------------------------------------------
// Where each person stands

export type PersonStatus =
  | { kind: 'yours' }
  | { kind: 'paid_bill' }
  | { kind: 'received'; at: string }
  | { kind: 'says_paid'; at: string; event: SplitEvent }
  | { kind: 'waiting'; since: string | null }

/** The latest word on each person: received, says they paid, or still waiting. */
export function personStatus(split: Split, person: SplitPerson, events: SplitEvent[]): PersonStatus {
  if (person.id === split.paidBy) return { kind: 'paid_bill' }
  if (person.me) {
    const done = events.filter((e) => e.person === person.id && e.kind === 'received').pop()
    return done ? { kind: 'received', at: done.createdAt } : { kind: 'yours' }
  }
  const opened = events.find((e) => e.person === person.id && e.kind === 'opened')
  let status: PersonStatus = { kind: 'waiting', since: split.sharedAt?.[person.id] ?? opened?.createdAt ?? null }
  for (const e of events) {
    if (e.person !== person.id) continue
    if (e.kind === 'received') status = { kind: 'received', at: e.createdAt }
    else if (e.kind === 'paid' && status.kind !== 'received') status = { kind: 'says_paid', at: e.createdAt, event: e }
    else if (e.kind === 'not_received' && status.kind === 'says_paid') status = { kind: 'waiting', since: status.at }
  }
  return status
}

export interface SplitSummary {
  shares: Map<string, number>
  /** You paid: what is still to come back to you. */
  toCome: number
  /** You paid: what the others owe in all. */
  othersOwe: number
  /** Someone else paid: what you still owe them. */
  youOwe: number
  /** People who said they paid and wait for you to confirm. */
  claims: { person: SplitPerson; event: SplitEvent }[]
  done: number
  owing: number
  settled: boolean
}

export function summarize(split: Split, events: SplitEvent[]): SplitSummary {
  const amounts = computeShares(split.total, split.method, split.people)
  const shares = new Map(split.people.map((p, i) => [p.id, amounts[i]]))
  const me = split.people.find((p) => p.me)
  const iPaid = me?.id === split.paidBy
  let toCome = 0
  let othersOwe = 0
  let youOwe = 0
  let done = 0
  let owing = 0
  const claims: SplitSummary['claims'] = []
  for (const p of split.people) {
    if (p.id === split.paidBy) continue
    const share = shares.get(p.id) ?? 0
    const st = personStatus(split, p, events)
    if (iPaid) {
      owing++
      othersOwe += share
      if (st.kind === 'received') done++
      else toCome += share
      if (st.kind === 'says_paid') claims.push({ person: p, event: st.event })
    } else if (p.me) {
      owing = 1
      if (st.kind === 'received') done = 1
      else youOwe = share
    }
  }
  return { shares, toCome: round2(toCome), othersOwe: round2(othersOwe), youOwe: round2(youOwe), claims, done, owing, settled: owing > 0 ? done >= owing : true }
}

export interface PendingSplit {
  split: Split
  /** Still to come back to you. */
  amount: number
  /** How many friends have not paid yet. */
  people: number
}

/**
 * Splits you paid for that friends still owe you on, newest first. One made from an expense that is itself waiting
 * to be reimbursed (`alreadyWaiting`) is left out, so the same money is not counted twice.
 */
export function pendingSplits(splits: (Split | null)[], eventsBySplit: Map<string, SplitEvent[]>, alreadyWaiting: Set<string>): PendingSplit[] {
  const out: PendingSplit[] = []
  for (const split of splits) {
    if (!split || (split.expenseId && alreadyWaiting.has(split.expenseId))) continue
    const sum = summarize(split, eventsBySplit.get(split.id) ?? [])
    if (sum.toCome > 0) out.push({ split, amount: sum.toCome, people: sum.owing - sum.done })
  }
  return out.sort((a, b) => b.split.date.localeCompare(a.split.date))
}

// ---------------------------------------------------------------------------------------------------------------
// Ids, keys and links

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
export function randomId(length: number) {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  let out = ''
  for (const b of bytes) out += ALPHA[b % ALPHA.length]
  return out
}

function toBase64Url(bytes: Uint8Array) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string) {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4))
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

export const newSplitKey = () => toBase64Url(crypto.getRandomValues(new Uint8Array(32)))
export const newPersonId = () => randomId(6)

/** The link one friend gets. Their id tells you who opened it; the key after '#' never reaches the server. */
export function splitLink(split: Pick<Split, 'token' | 'key'>, personId: string) {
  return `https://faithfulportion.site/app/?split=${split.token}&p=${personId}#${split.key}`
}

/** A split link in the address bar (web): the token, the person and the key. */
export function splitLinkFromUrl(): { token: string; person: string | null; key: string } | null {
  if (typeof location === 'undefined') return null
  const q = new URLSearchParams(location.search)
  const token = q.get('split')
  const key = location.hash.replace(/^#/, '')
  if (!token || !/^[A-Za-z0-9]{8,32}$/.test(token) || !key) return null
  return { token, person: q.get('p'), key }
}

/** "Dinner" reads as "dinner" inside a sentence; "E2E test" and "KFC" stay as typed. */
export function inSentence(title: string) {
  return /^[A-Z][a-z]/.test(title) ? title[0].toLowerCase() + title.slice(1) : title
}

/** The message a friend gets; you can change it before sending. */
export function shareMessage(split: Pick<Split, 'title'>, share: number, money: (n: number) => string, link: string) {
  return (
    `Hi!\nJust a friendly reminder for the ${money(share)} we split on ${inSentence(split.title)}.\n\n` +
    `You can see further details here. No sign-in needed:\n${link}\n\nNo rush, please pay me back when convenient!`
  )
}

/**
 * A phone number as WhatsApp wants it: digits with the country code. A 10-digit Indian number gets 91 in front
 * (when you use rupees); one starting with + or 00 keeps its own code. Undefined when it is not a phone number.
 */
export function cleanPhone(raw: string | undefined, currencyCode = 'INR') {
  if (!raw) return undefined
  const plus = raw.trim().startsWith('+') || raw.trim().startsWith('00')
  let d = raw.replace(/\D/g, '')
  if (raw.trim().startsWith('00')) d = d.slice(2)
  if (!plus && currencyCode === 'INR') {
    if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
    if (d.length === 10) d = '91' + d
  }
  return d.length >= 8 && d.length <= 15 ? d : undefined
}

/** "+91 98123 45210" for showing a saved number. */
export function showPhone(digits: string | undefined) {
  if (!digits) return ''
  if (digits.startsWith('91') && digits.length === 12) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`
  return `+${digits}`
}

/** A WhatsApp link with the message filled in; to the person's number when there is one. */
export function whatsappLink(message: string, phone?: string) {
  const to = phone?.replace(/\D/g, '') ?? ''
  return `https://wa.me/${to}?text=${encodeURIComponent(message)}`
}

// ---------------------------------------------------------------------------------------------------------------
// Saving and reading

export function publicCopy(split: Split, owner: string, currency: string): PublicSplit {
  const amounts = computeShares(split.total, split.method, split.people)
  return {
    v: 1,
    owner,
    title: split.title,
    place: split.place,
    date: split.date,
    total: split.total,
    currency,
    method: split.method,
    paidBy: split.paidBy,
    people: split.people.map((p, i) => ({ id: p.id, name: p.me ? owner : p.name, share: amounts[i], me: p.me || undefined })),
  }
}

const publicContext = (token: string) => `split-public:${token}`
const eventContext = (token: string, person: string) => `split-event:${token}:${person}`

export async function saveSplit(split: Split, owner: string, currency: string) {
  if (IS_DEMO) return
  const key = fromBase64Url(split.key)
  const { error } = await supabase.from('splits').upsert({
    id: split.id,
    token: split.token,
    data: split,
    public_enc: lockJson(key, publicCopy(split, owner, currency), publicContext(split.token)),
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export async function deleteSplit(id: string) {
  if (IS_DEMO) return
  const { error } = await supabase.from('splits').delete().eq('id', id)
  if (error) throw error
}

/** You confirm (or not) that a person's money came to you. */
export async function recordReceived(splitId: string, personId: string, kind: 'received' | 'not_received' = 'received') {
  if (IS_DEMO) return
  const { data } = await supabase.auth.getUser()
  const { error } = await supabase.from('split_events').insert({ split_id: splitId, person: personId, kind, by_user: data.user?.id })
  if (error) throw error
}

/** The note a friend left when they said they paid (only you and they can open it). */
export function openPaidNote(split: Pick<Split, 'token' | 'key'>, event: Pick<SplitEvent, 'person' | 'enc'>): PaidNote | null {
  if (!event.enc) return null
  try {
    return openJson<PaidNote>(fromBase64Url(split.key), event.enc, eventContext(split.token, event.person))
  } catch {
    return null
  }
}

export interface OpenedSplit {
  split: PublicSplit
  events: { person: string; kind: SplitEvent['kind']; at: string; mine: boolean }[]
  me: { id: string; email: string; name: string } | null
}

/** A friend opening their link. Null when the link is wrong or no longer shared. */
export async function openSharedSplit(token: string, person: string | null, key: string): Promise<OpenedSplit | null> {
  const { data, error } = await supabase.rpc('split_open', { p_token: token, p_person: person })
  if (error) throw error
  const raw = data as { public_enc: string | null; events: OpenedSplit['events']; me: OpenedSplit['me'] } | null
  if (!raw?.public_enc) return null
  try {
    return { split: openJson<PublicSplit>(fromBase64Url(key), raw.public_enc, publicContext(token)), events: raw.events, me: raw.me }
  } catch {
    return null
  }
}

export async function markPaid(token: string, person: string, key: string, note: PaidNote) {
  const enc = lockJson(fromBase64Url(key), note, eventContext(token, person))
  const { error } = await supabase.rpc('split_mark_paid', { p_token: token, p_person: person, p_enc: enc })
  if (error) throw error
}

/** People you have split with before, newest first, one each (by name). */
export function pastPeople(splits: Split[]) {
  const seen = new Map<string, { person: SplitPerson; count: number }>()
  for (const s of [...splits].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    for (const p of s.people) {
      if (p.me) continue
      const k = p.name.trim().toLowerCase()
      const cur = seen.get(k)
      if (cur) cur.count++
      else seen.set(k, { person: { id: p.id, name: p.name, phone: p.phone }, count: 1 })
    }
  }
  return [...seen.values()].sort((a, b) => b.count - a.count)
}

/** Friends across all splits: what each owes you (positive) or you owe them (negative). */
export function friendBalances(splits: Split[], eventsBySplit: Map<string, SplitEvent[]>) {
  const out = new Map<string, { name: string; phone?: string; balance: number; open: number; claims: number; lastTitle: string }>()
  for (const s of splits) {
    const events = eventsBySplit.get(s.id) ?? []
    const shares = new Map(s.people.map((p, i) => [p.id, computeShares(s.total, s.method, s.people)[i]]))
    const me = s.people.find((p) => p.me)
    for (const p of s.people) {
      if (p.me) continue
      const k = p.name.trim().toLowerCase()
      const row = out.get(k) ?? { name: p.name, phone: p.phone, balance: 0, open: 0, claims: 0, lastTitle: s.title }
      if (s.paidBy === me?.id) {
        const st = personStatus(s, p, events)
        if (st.kind !== 'received') {
          row.balance += shares.get(p.id) ?? 0
          row.open++
          if (st.kind === 'says_paid') row.claims++
        }
      } else if (s.paidBy === p.id && me) {
        const st = personStatus(s, me, events)
        if (st.kind !== 'received') {
          row.balance -= shares.get(me.id) ?? 0
          row.open++
          row.lastTitle = s.title
        }
      }
      out.set(k, row)
    }
  }
  return [...out.values()].map((r) => ({ ...r, balance: round2(r.balance) }))
}
