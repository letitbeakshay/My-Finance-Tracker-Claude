#!/usr/bin/env node
// Makes and lists the invite codes people need to create an account.
//
//   node scripts/invite-codes.mjs                       list every code and how often it was used
//   node scripts/invite-codes.mjs new 10                make 10 codes, one person each
//   node scripts/invite-codes.mjs new 1 "Church" 25     make 1 code for 25 people, labelled "Church"
//   node scripts/invite-codes.mjs stop ABCD-1234        stop a code from being used again
//
// Uses the same Supabase access token as scripts/db-migrate.mjs.
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const token = (process.env.SUPABASE_ACCESS_TOKEN || readFileSync(join(homedir(), '.config/finance-tracker/supabase-token'), 'utf8')).trim()
const url = process.env.VITE_SUPABASE_URL || readFileSync(join(root, '.env'), 'utf8').match(/^VITE_SUPABASE_URL=(.*)$/m)[1].trim()
const ref = new URL(url).hostname.split('.')[0]

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(body.message || `The database said ${res.status}`)
  return body
}
const text = (s) => (s ? `'${String(s).replace(/'/g, "''")}'` : 'null')
const whole = (s, fallback) => (Number.isInteger(Number(s)) && Number(s) > 0 ? Number(s) : fallback)
const show = (c) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c)

const [what = 'list', a, b, c] = process.argv.slice(2)
if (what === 'new') {
  const made = await sql(`select code from make_invite_codes(${whole(a, 1)}, ${text(b)}, ${whole(c, 1)})`)
  for (const r of made) console.log(show(r.code))
} else if (what === 'stop') {
  const done = await sql(`update invite_codes set expires_at = now() where code = invite_norm(${text(a)}) returning code`)
  console.log(done.length ? `${show(done[0].code)} can no longer be used.` : 'There is no such code.')
} else {
  const rows = await sql('select code, label, uses, max_uses, expires_at < now() as stopped from invite_codes order by created_at, code')
  if (!rows.length) console.log('No codes yet. Make some with: node scripts/invite-codes.mjs new 10')
  for (const r of rows) console.log([show(r.code), `used ${r.uses} of ${r.max_uses}`, r.stopped ? 'stopped' : '', r.label ?? ''].filter(Boolean).join('   '))
}
