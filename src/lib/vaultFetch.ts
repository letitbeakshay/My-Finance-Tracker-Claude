/**
 * Sits between the app and the database. Private fields are locked just before a request leaves the device and
 * opened just after an answer arrives, for every screen at once, so no part of the app can forget to do it.
 * The database checks too: once an account is encrypted it refuses rows that are not (supabase/schema.sql).
 */
import { lockJson, openJson } from './vaultCrypto'

type Row = Record<string, unknown>

/** What is private in each table. Must match vault_columns() in supabase/schema.sql. */
export const PRIVATE_FIELDS: Record<string, readonly string[]> = {
  expenses: ['amount', 'type', 'payment_method', 'notes', 'bank_ref', 'pleases_god', 'reimbursed'],
  categories: ['name', 'icon', 'color', 'default_type', 'reimbursable'],
  payment_accounts: ['label', 'type', 'bank_name', 'last4', 'icon', 'interest_rate', 'credit_limit', 'statement_day', 'due_day'],
  app_settings: ['giving_percent', 'saving_percent', 'pause_threshold', 'photo'],
  incomes: ['amount', 'source', 'notes', 'bank_ref'],
  loans: ['name', 'kind', 'principal', 'paid', 'emi', 'interest_rate', 'tenure_months', 'emis_paid', 'schedule', 'next_due_date', 'notes'],
  budgets: ['monthly_limit'],
  budget_items: ['name', 'amount'],
  savings_plans: ['name', 'kind', 'institution', 'target', 'monthly', 'opening', 'interest_rate', 'start_date', 'maturity_date', 'notes'],
  reflections: ['gratitude', 'improve', 'commitment'],
  splits: ['data'],
}

/** Set on requests that must see rows exactly as stored (used while an account is being encrypted). */
export const RAW_HEADER = 'x-vault-raw'

let dataKey: Uint8Array | null = null
/** Opened rows, by their locked text: several screens load the same rows, and opening is the slow part. */
const opened = new Map<string, Row>()

export const getDataKey = () => dataKey

export function setDataKey(key: Uint8Array | null) {
  dataKey = key
  opened.clear()
}

export function lockRow(key: Uint8Array, table: string, row: Row) {
  const secret: Row = {}
  for (const f of PRIVATE_FIELDS[table]) if (row[f] !== undefined && row[f] !== null) secret[f] = row[f]
  return lockJson(key, secret, `${table}:${String(row.id)}`)
}

/** The private fields of a locked row; ones that were empty come back as null. */
export function openFields(key: Uint8Array, table: string, id: unknown, enc: string): Row {
  const secret = openJson<Row>(key, enc, `${table}:${String(id)}`)
  return Object.fromEntries(PRIVATE_FIELDS[table].map((f) => [f, secret[f] ?? null]))
}

export function openRow<T extends Row>(key: Uint8Array, table: string, row: T): T {
  const { enc, ...rest } = row
  if (typeof enc !== 'string') return rest as T
  return { ...rest, ...openFields(key, table, row.id, enc) } as T
}

function openCached(table: string, row: Row, wanted: Set<string> | null): Row {
  const { enc, ...rest } = row
  let full: Row = rest
  if (typeof enc === 'string') {
    let fields = opened.get(enc)
    if (!fields) {
      fields = openFields(dataKey!, table, row.id, enc)
      if (opened.size > 30000) opened.clear()
      opened.set(enc, fields)
    }
    full = { ...rest, ...fields }
  }
  return wanted ? Object.fromEntries(Object.entries(full).filter(([k]) => wanted.has(k))) : full
}

/** Asks for the locked text as well when a request names only some columns. */
function widenSelect(url: URL) {
  const select = url.searchParams.get('select')
  if (!select || select === '*') return null
  const wanted = new Set(select.split(','))
  url.searchParams.set('select', [...new Set([...wanted, 'id', 'enc'])].join(','))
  return wanted
}

async function openResponse(table: string, res: Response, wanted: Set<string> | null) {
  if (!res.ok || res.status === 204) return res
  const text = await res.text()
  const headers: Record<string, string> = { 'content-type': res.headers.get('content-type') ?? 'application/json' }
  const range = res.headers.get('content-range')
  if (range) headers['content-range'] = range
  if (!text) return new Response(text, { status: res.status, headers })
  const data = JSON.parse(text) as Row | Row[] | null
  const out = Array.isArray(data) ? data.map((r) => openCached(table, r, wanted)) : data && openCached(table, data, wanted)
  return new Response(JSON.stringify(out), { status: res.status, headers })
}

// Changing part of a row means opening it, changing it and locking it again; one at a time, so two quick
// changes to the same row cannot undo each other.
let queue: Promise<unknown> = Promise.resolve()
function inTurn<T>(job: () => Promise<T>) {
  const run = queue.then(job, job)
  queue = run.catch(() => undefined)
  return run
}

export function withVault(base: typeof fetch): typeof fetch {
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const table = /\/rest\/v1\/([a-z_]+)$/.exec(url.pathname)?.[1]
    if (!table || !(table in PRIVATE_FIELDS)) return base(input, init)

    const headers = new Headers(init?.headers)
    if (headers.has(RAW_HEADER)) {
      headers.delete(RAW_HEADER)
      return base(url.toString(), { ...init, headers })
    }
    const method = (init?.method ?? 'GET').toUpperCase()
    if (method === 'HEAD' || method === 'DELETE') return base(input, init)
    // Never send anything in the clear, and never show locked rows as if they were empty.
    if (!dataKey) throw new Error('Your data is locked. Please reopen the app.')
    const key = dataKey

    const wanted = widenSelect(url)
    if (method === 'GET') return openResponse(table, await base(url.toString(), init), wanted)

    const body = JSON.parse(String(init?.body ?? '{}')) as Row | Row[]
    const isPrivate = (f: string) => PRIVATE_FIELDS[table].includes(f)
    const open = (row: Row) => Object.fromEntries(Object.entries(row).filter(([f]) => !isPrivate(f)))
    const send = async (next: Row | Row[]) => openResponse(table, await base(url.toString(), { ...init, body: JSON.stringify(next) }), wanted)

    if (method === 'POST') {
      const lock = (row: Row): Row => {
        if (row.id == null) throw new Error('A row needs an id before it can be saved.')
        return { ...open(row), enc: lockRow(key, table, row) }
      }
      const next = Array.isArray(body) ? body.map(lock) : lock(body)
      if (url.searchParams.has('columns')) {
        const names = new Set((Array.isArray(next) ? next : [next]).flatMap((r) => Object.keys(r)))
        url.searchParams.set('columns', [...names].map((n) => `"${n}"`).join(','))
      }
      return send(next)
    }

    // PATCH
    const change = body as Row
    if (!Object.keys(change).some(isPrivate)) return send(change)
    return inTurn(async () => {
      const look = new URL(url)
      look.searchParams.set('select', 'id,enc')
      const readHeaders = new Headers(headers)
      for (const h of ['prefer', 'content-type', 'content-length']) readHeaders.delete(h)
      readHeaders.set('accept', 'application/json')
      const res = await base(look.toString(), { headers: readHeaders })
      if (!res.ok) return res
      const rows = (await res.json()) as { id: string; enc: string | null }[]
      if (rows.length === 0) return send(open(change))
      if (rows.length > 1) throw new Error('Private fields can only be changed one row at a time.')
      const [row] = rows
      if (!row.enc) throw new Error('This row is not encrypted yet. Please reopen the app.')
      return send({ ...open(change), enc: lockRow(key, table, { ...openFields(key, table, row.id, row.enc), ...change, id: row.id }) })
    })
  }
}
