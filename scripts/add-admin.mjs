#!/usr/bin/env node
// Lets someone into the admin panel (https://faithfulportion.site/admin/).
//
//   node scripts/add-admin.mjs someone@example.com
//
// Someone who already has an account keeps their password. Someone new gets an account with a random password, saved
// to a private file on this computer (never printed), which they must replace the first time they sign in.
import { chmodSync, readFileSync, writeFileSync } from 'node:fs'
import { randomInt } from 'node:crypto'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const email = (process.argv[2] || '').trim().toLowerCase()
if (!/^[^@\s'"\\$]+@[^@\s'"\\$]+\.[^@\s'"\\$]+$/.test(email)) {
  console.error('Give an email address: node scripts/add-admin.mjs someone@example.com')
  process.exit(1)
}
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const config = join(homedir(), '.config/finance-tracker')
const token = (process.env.SUPABASE_ACCESS_TOKEN || readFileSync(join(config, 'supabase-token'), 'utf8')).trim()
const url = process.env.VITE_SUPABASE_URL || readFileSync(join(root, '.env'), 'utf8').match(/^VITE_SUPABASE_URL=(.*)$/m)[1].trim()

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${new URL(url).hostname.split('.')[0]}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(body.message || `The database said ${res.status}`)
  return body
}

const [there] = await sql(`select id from auth.users where lower(email) = '${email}'`)
if (there) {
  await sql(`insert into admins (user_id) values ('${there.id}') on conflict do nothing`)
  console.log(`${email} is an admin and signs in with the password they already have.`)
} else {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'
  const password = Array.from({ length: 16 }, () => letters[randomInt(letters.length)]).join('') + randomInt(2, 10)
  await sql(`do $$
declare u uuid := gen_random_uuid(); c text;
begin
  select code into c from make_invite_codes(1, 'Admin');
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', '${email}',
    extensions.crypt('${password}', extensions.gen_salt('bf', 10)), now(), '{"provider":"email","providers":["email"]}',
    jsonb_build_object('invite_code', c), now(), now(), '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (u::text, u, jsonb_build_object('sub', u, 'email', '${email}', 'email_verified', true), 'email', now(), now());
  insert into admins (user_id, first_hash) select id, encrypted_password from auth.users where id = u;
end $$`)
  const file = join(config, `admin-login-${email.split('@')[0].replace(/[^a-z0-9.-]/g, '')}.txt`)
  writeFileSync(file, `Faithful Portion admin\nhttps://faithfulportion.site/admin/\n\nEmail: ${email}\nFirst password: ${password}\n\nYou will be asked to choose your own password when you first sign in.\n`, { mode: 0o600 })
  chmodSync(file, 0o600)
  console.log(`${email} is an admin. Their first password is in ${file}`)
}
