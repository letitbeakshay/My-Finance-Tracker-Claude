-- Finance Tracker — Supabase schema
-- Safe to re-run any time: every statement is idempotent, so this file is
-- both the fresh-install script and the migration script for an existing
-- database (new tables/columns get added, existing ones are left alone).
--
-- Accounts: people sign up with Supabase Auth, and every row belongs to the person
-- who created it (user_id). Row Level Security lets each signed-in person read and
-- change only their own rows. See the "Accounts" section at the end of this file.

create table if not exists categories (
  id text primary key,
  name text not null,
  icon text not null,
  color text,
  archived boolean not null default false,
  sort_order integer not null default 0,
  wallet_id text,
  created_at timestamptz not null default now()
);

-- Safety net for a database that already has `categories` from before
-- sort_order existed.
alter table categories add column if not exists sort_order integer not null default 0;

-- Backfill sort_order for any existing rows that are all still at the
-- default 0 (i.e. never explicitly ordered yet), using creation order.
do $$
begin
  if not exists (select 1 from categories where sort_order <> 0) then
    with ordered as (
      select id, row_number() over (order by created_at) - 1 as rn
      from categories
    )
    update categories set sort_order = ordered.rn
    from ordered
    where categories.id = ordered.id;
  end if;
end $$;

create table if not exists payment_accounts (
  id text primary key,
  label text not null,
  type text not null check (type in ('bank_account', 'credit_card')),
  bank_name text,
  last4 text,
  icon text not null default '🏦',
  archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table payment_accounts add column if not exists interest_rate numeric;
alter table payment_accounts add column if not exists credit_limit numeric;
alter table payment_accounts add column if not exists statement_day integer;
alter table payment_accounts add column if not exists due_day integer;

-- Debit cards are a third kind of account.
alter table payment_accounts drop constraint if exists payment_accounts_type_check;
alter table payment_accounts add constraint payment_accounts_type_check
  check (type in ('bank_account', 'debit_card', 'credit_card'));

create table if not exists expenses (
  id text primary key,
  amount numeric not null,
  category_id text not null references categories(id),
  type text not null check (type in ('need', 'want', 'savings')),
  payment_method text not null check (
    payment_method in ('upi', 'credit_card', 'debit_card', 'cash', 'bank_transfer', 'wallet')
  ),
  account_id text references payment_accounts(id),
  notes text,
  date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Reserved for future features (recurring automation, multi-wallet, SMS/OCR import).
  recurring_id text,
  wallet_id text,
  source text default 'manual',
  attachment_id text
);

-- Safety net for a database that already has `expenses` from before
-- account_id existed.
alter table expenses add column if not exists account_id text references payment_accounts(id);

create table if not exists app_settings (
  id text primary key default 'app',
  currency text not null default '₹',
  onboarded_at timestamptz
);

create table if not exists incomes (
  id text primary key,
  amount numeric not null,
  source text not null,
  account_id text references payment_accounts(id),
  notes text,
  date date not null,
  created_at timestamptz not null default now()
);

-- Money borrowed from (kind = 'borrowed') or lent to (kind = 'lent') someone.
-- Outstanding balance is principal - paid.
create table if not exists loans (
  id text primary key,
  name text not null,
  kind text not null default 'borrowed' check (kind in ('borrowed', 'lent')),
  principal numeric not null,
  paid numeric not null default 0,
  emi numeric,
  next_due_date date,
  notes text,
  closed boolean not null default false,
  created_at timestamptz not null default now()
);

alter table loans add column if not exists interest_rate numeric;
alter table loans add column if not exists tenure_months integer;
alter table loans add column if not exists emis_paid integer not null default 0;
alter table loans add column if not exists schedule jsonb;

-- Stewardship plan (giving / saving targets, large-purchase pause).
alter table app_settings add column if not exists giving_percent numeric not null default 10;
alter table app_settings add column if not exists saving_percent numeric not null default 10;
alter table app_settings add column if not exists pause_threshold numeric not null default 2000;
-- Your profile photo, a small picture as text. Locked with your key like the other private columns.
alter table app_settings add column if not exists photo text;
alter table app_settings add column if not exists giving_seeded boolean not null default false;

-- Allow 'giving' as an expense type. The original check constraint is
-- replaced; the loop finds it by definition so this is safe to re-run.
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'expenses'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%need%want%savings%'
      and pg_get_constraintdef(oid) not ilike '%giving%'
  loop
    execute format('alter table expenses drop constraint %I', c);
  end loop;
  if not exists (
    select 1 from pg_constraint where conrelid = 'expenses'::regclass and conname = 'expenses_type_check'
  ) then
    alter table expenses add constraint expenses_type_check
      check (type in ('need', 'want', 'savings', 'giving'));
  end if;
end $$;

-- Monthly accountability reflection; id is the month, 'yyyy-MM'.
create table if not exists reflections (
  id text primary key,
  gratitude text,
  improve text,
  commitment text,
  updated_at timestamptz not null default now()
);

-- Monthly spending limits. id is 'overall' (all needs + wants) or a category id.
create table if not exists budgets (
  id text primary key,
  category_id text references categories(id) on delete cascade,
  monthly_limit numeric not null check (monthly_limit > 0),
  created_at timestamptz not null default now()
);

create index if not exists incomes_date_idx on incomes (date);

create index if not exists expenses_date_idx on expenses (date);
create index if not exists expenses_category_id_idx on expenses (category_id);
create index if not exists expenses_account_id_idx on expenses (account_id);

alter table categories enable row level security;
alter table payment_accounts enable row level security;
alter table expenses enable row level security;
alter table app_settings enable row level security;
-- Sub-categories, "pleases God" and reimbursement tracking .
-- A category can sit under another one (Coffee under Eating Out).
alter table categories add column if not exists parent_id text references categories(id) on delete set null;
-- Spending here is paid back by someone else (kept apart from your own spending).
alter table categories add column if not exists reimbursable boolean not null default false;
-- The type suggested on the Type screen for this category.
alter table categories add column if not exists default_type text
  check (default_type in ('need', 'want', 'savings', 'giving'));

-- Did this spending please God? (null = not answered, e.g. older expenses)
alter table expenses add column if not exists pleases_god boolean;
alter table expenses add column if not exists bank_ref text;
alter table incomes add column if not exists bank_ref text;
-- For reimbursable categories: has the money been paid back?
alter table expenses add column if not exists reimbursed boolean not null default false;

create index if not exists categories_parent_idx on categories (parent_id);

-- Monthly budget plan .
create table if not exists budget_items (
  id text primary key,
  name text not null,
  amount numeric not null check (amount >= 0),
  category_id text references categories(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table budget_items add column if not exists category_ids text[] not null default '{}';

-- A plan line either repeats every month or belongs to one month only.
alter table budget_items add column if not exists recurring boolean not null default true;
alter table budget_items add column if not exists start_month text;
alter table budget_items add column if not exists end_month text;
update budget_items set start_month = to_char(created_at, 'YYYY-MM') where start_month is null;

alter table budget_items enable row level security;
-- Live updates in the app.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'budget_items'
  ) then
    alter publication supabase_realtime add table budget_items;
  end if;
end $$;

-- If the data-safety archive is installed, protect this table too.
do $$
begin
  if to_regproc('archive_row') is not null then
    drop trigger if exists archive_budget_items on budget_items;
    create trigger archive_budget_items before update or delete on budget_items
      for each row execute function archive_row();
  end if;
end $$;

-- Savings plans: FD, RD, SIP, emergency fund… with a target, and where each is kept.
create table if not exists savings_plans (
  id text primary key,
  name text not null,
  kind text not null default 'other',
  institution text,
  account_id text references payment_accounts(id) on delete set null,
  target numeric,
  monthly numeric,
  opening numeric not null default 0,
  interest_rate numeric,
  start_date date,
  maturity_date date,
  notes text,
  closed boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table savings_plans enable row level security;
alter table expenses add column if not exists savings_plan_id text references savings_plans(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'savings_plans'
  ) then
    alter publication supabase_realtime add table savings_plans;
  end if;
end $$;

do $$
begin
  if to_regproc('archive_row') is not null then
    drop trigger if exists archive_savings_plans on savings_plans;
    create trigger archive_savings_plans before update or delete on savings_plans
      for each row execute function archive_row();
  end if;
end $$;

alter table incomes enable row level security;
alter table loans enable row level security;
alter table reflections enable row level security;
alter table budgets enable row level security;

-- Enable realtime so the app reflects changes instantly without polling.
-- Guarded because newer Supabase projects auto-add every public table to
-- supabase_realtime already, which makes a bare ADD TABLE fail on re-run.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'categories'
  ) then
    alter publication supabase_realtime add table categories;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'payment_accounts'
  ) then
    alter publication supabase_realtime add table payment_accounts;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'expenses'
  ) then
    alter publication supabase_realtime add table expenses;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'app_settings'
  ) then
    alter publication supabase_realtime add table app_settings;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'incomes'
  ) then
    alter publication supabase_realtime add table incomes;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'loans'
  ) then
    alter publication supabase_realtime add table loans;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reflections'
  ) then
    alter publication supabase_realtime add table reflections;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'budgets'
  ) then
    alter publication supabase_realtime add table budgets;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Data safety net: every row that is deleted or overwritten is first copied into a
-- private archive (deleted_rows). The app and the public API key cannot read, change
-- or delete it, so even an accidental or malicious wipe can be undone from the SQL editor.
-- To look: select id, table_name, action, changed_at, row_data from deleted_rows order by id desc limit 50;
-- ---------------------------------------------------------------------------
create table if not exists deleted_rows (
  id bigint generated always as identity primary key,
  table_name text not null,
  action text not null,            -- 'DELETE' or 'UPDATE' (the row as it was before)
  row_data jsonb not null,
  changed_at timestamptz not null default now()
);

alter table deleted_rows enable row level security;   -- no policies: the public key gets nothing
revoke all on deleted_rows from anon, authenticated;

create or replace function archive_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into deleted_rows (table_name, action, row_data)
  values (tg_table_name, tg_op, to_jsonb(old));
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

revoke all on function archive_row() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'categories', 'payment_accounts', 'expenses', 'app_settings',
    'incomes', 'loans', 'budgets', 'budget_items', 'reflections'
  ] loop
    execute format('drop trigger if exists archive_%1$s on %1$I', t);
    execute format(
      'create trigger archive_%1$s before update or delete on %1$I for each row execute function archive_row()',
      t
    );
  end loop;
end $$;


-- ---------------------------------------------------------------------------
-- Accounts. Every row belongs to the person who signed in (user_id, filled in
-- automatically from their login). Nobody can see or change anyone else's rows.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'categories', 'payment_accounts', 'expenses', 'app_settings', 'incomes',
    'loans', 'budgets', 'budget_items', 'savings_plans', 'reflections'
  ] loop
    execute format(
      'alter table %I add column if not exists user_id uuid default auth.uid() references auth.users(id) on delete cascade', t);
    execute format('create index if not exists %I on %I (user_id)', t || '_user_idx', t);
  end loop;
end $$;

-- Rows that are saved by someone else's reference (a category, a bank account, a savings plan)
-- must point at that person's own things, never at another person's.
create or replace function check_owned_refs() returns trigger
language plpgsql as $$
declare j jsonb := to_jsonb(new);
begin
  if j->>'category_id' is not null and not exists (select 1 from categories where id = j->>'category_id') then
    raise exception 'That category is not yours.';
  end if;
  if j->>'parent_id' is not null and not exists (select 1 from categories where id = j->>'parent_id') then
    raise exception 'That category is not yours.';
  end if;
  if j->>'account_id' is not null and not exists (select 1 from payment_accounts where id = j->>'account_id') then
    raise exception 'That account is not yours.';
  end if;
  if j->>'savings_plan_id' is not null and not exists (select 1 from savings_plans where id = j->>'savings_plan_id') then
    raise exception 'That savings plan is not yours.';
  end if;
  if jsonb_typeof(j->'category_ids') = 'array' and exists (
    select 1 from jsonb_array_elements_text(j->'category_ids') x where not exists (select 1 from categories c where c.id = x)
  ) then
    raise exception 'That category is not yours.';
  end if;
  return new;
end $$;

do $$
begin
  drop trigger if exists owned_refs on categories;
  create trigger owned_refs before insert or update of parent_id on categories for each row execute function check_owned_refs();
  drop trigger if exists owned_refs on expenses;
  create trigger owned_refs before insert or update of category_id, account_id, savings_plan_id on expenses for each row execute function check_owned_refs();
  drop trigger if exists owned_refs on budgets;
  create trigger owned_refs before insert or update of category_id on budgets for each row execute function check_owned_refs();
  drop trigger if exists owned_refs on budget_items;
  create trigger owned_refs before insert or update of category_id, category_ids on budget_items for each row execute function check_owned_refs();
  drop trigger if exists owned_refs on savings_plans;
  create trigger owned_refs before insert or update of account_id on savings_plans for each row execute function check_owned_refs();
  drop trigger if exists owned_refs on incomes;
  create trigger owned_refs before insert or update of account_id on incomes for each row execute function check_owned_refs();
end $$;

-- Deletes the signed-in person and everything of theirs (every table above cascades from the login).
-- The private recovery archive is cleaned too, so nothing of theirs is left behind.
create or replace function delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in.';
  end if;
  delete from auth.users where id = uid;
  delete from public.deleted_rows where row_data->>'user_id' = uid::text;
  delete from vault.secrets where name = 'records-key:' || uid;
end $$;

revoke all on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;

-- @@LOCKDOWN@@
-- Everything below closes the database to the public key. Existing rows must be given to their owner
-- first (scripts/claim-data.mjs); until then they stay hidden rather than exposed.
do $$
declare t text;
begin
  foreach t in array array[
    'categories', 'payment_accounts', 'expenses', 'app_settings', 'incomes',
    'loans', 'budgets', 'budget_items', 'savings_plans', 'reflections'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_allow_all', t);
    execute format('drop policy if exists %I on %I', t || '_own', t);
    execute format(
      'create policy %I on %I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_own', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    -- Once every row has an owner, a row can never be saved without one.
    if not exists (select 1 from information_schema.columns where table_name = t and column_name = 'user_id' and is_nullable = 'NO') then
      begin
        execute format('alter table %I alter column user_id set not null', t);
      exception when not_null_violation then
        raise notice 'Table % still has rows without an owner; left as is.', t;
      end;
    end if;
  end loop;
end $$;

-- These three tables had one row per id for the whole database; now it is one per person.
do $$
declare t text; pk text;
begin
  foreach t in array array['app_settings', 'budgets', 'reflections'] loop
    select conname into pk from pg_constraint where conrelid = t::regclass and contype = 'p' and array_length(conkey, 1) = 1;
    if pk is not null and exists (
      select 1 from information_schema.columns where table_name = t and column_name = 'user_id' and is_nullable = 'NO'
    ) then
      execute format('alter table %I drop constraint %I', t, pk);
      execute format('alter table %I add primary key (user_id, id)', t);
    end if;
  end loop;
end $$;


-- Feedback from people using the app. They can send it, never read it back; admins read it in the admin panel.
create table if not exists feedback (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'idea',
  message text not null check (char_length(message) between 1 and 4000),
  app_version text,
  created_at timestamptz not null default now()
);

-- Set when an admin has dealt with it (admin panel, Feedback).
alter table feedback add column if not exists done_at timestamptz;

alter table feedback enable row level security;
drop policy if exists feedback_insert on feedback;
create policy feedback_insert on feedback for insert to authenticated with check (user_id = (select auth.uid()));
revoke all on feedback from anon, authenticated;
grant insert on feedback to authenticated;

-- A few per hour is plenty; this stops anyone flooding the table.
create or replace function limit_feedback() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from feedback where user_id = new.user_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too much feedback in a short time. Please try again later.';
  end if;
  return new;
end $$;

revoke all on function limit_feedback() from public, anon, authenticated;
drop trigger if exists limit_feedback on feedback;
create trigger limit_feedback before insert on feedback for each row execute function limit_feedback();

-- Waiting list from the public landing page (welcome/). Visitors are not signed in, so they can only
-- call join_waitlist(); nobody can read the list through the API. You read it in the SQL editor:
--   select created_at, email, name from waitlist order by id desc;
create table if not exists waitlist (
  id bigint generated always as identity primary key,
  email text not null,
  name text,
  source text,
  created_at timestamptz not null default now()
);
create unique index if not exists waitlist_email_key on waitlist (lower(email));

alter table waitlist enable row level security;
revoke all on waitlist from anon, authenticated;

-- Email check: join_waitlist() emails a 6-digit code (through the Google Sheet's Apps Script, below)
-- and verify_waitlist() confirms it. Everyone who joins is kept, confirmed or not.
alter table waitlist add column if not exists verified_at timestamptz;
alter table waitlist add column if not exists code text;
alter table waitlist add column if not exists code_sent_at timestamptz;
alter table waitlist add column if not exists code_tries int not null default 0;
alter table waitlist add column if not exists sends int not null default 0;
alter table waitlist add column if not exists sends_since timestamptz;
-- People who joined before the email check existed count as confirmed.
update waitlist set verified_at = created_at
where verified_at is null and code_sent_at is null and created_at < timestamptz '2026-11-22 00:00+00';

-- Copy sign-ups to a Google Sheet and send the code emails (an Apps Script web app). The address and
-- the shared secret live only in the database, never in this repo. Set or change them in the SQL editor:
--   insert into waitlist_hook (id, url, secret) values (1, '<web app url>', '<secret>')
--   on conflict (id) do update set url = excluded.url, secret = excluded.secret;
-- With no row there, nothing is sent and people join without the email check.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end $$;

create table if not exists waitlist_hook (
  id int primary key check (id = 1),
  url text not null,
  secret text not null
);
alter table waitlist_hook enable row level security;
revoke all on waitlist_hook from anon, authenticated;

-- Earlier version sent rows from a trigger; join_waitlist now does it.
drop trigger if exists send_waitlist_to_sheet on waitlist;
drop function if exists send_waitlist_to_sheet();

-- Sends one message to the Apps Script. True when it was queued; never raises.
create or replace function waitlist_notify(payload jsonb) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare h waitlist_hook;
begin
  select * into h from waitlist_hook where id = 1;
  if h.url is null then
    return false;
  end if;
  perform net.http_post(
    url => h.url,
    body => payload || jsonb_build_object('secret', h.secret),
    headers => '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds => 10000
  );
  return true;
exception when others then
  return false;
end $$;
revoke all on function waitlist_notify(jsonb) from public, anon, authenticated;

-- Returns 'sent' (a code is on its way), 'joined' (saved; no email check possible yet) or 'verified'
-- (already confirmed). Caps new sign-ups at 100 per 10 minutes across everyone, one code per 45 seconds
-- and five codes an hour per address.
create or replace function join_waitlist(p_email text, p_name text default null, p_source text default null)
returns text
language plpgsql security definer set search_path = public as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
  r waitlist;
  is_new boolean := false;
  new_code text;
begin
  if char_length(e) > 254 or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.';
  end if;

  select * into r from waitlist where lower(email) = e;
  if found and r.verified_at is not null then
    return 'verified';
  end if;
  if not found then
    if (select count(*) from waitlist where created_at > now() - interval '10 minutes') >= 100 then
      raise exception 'Lots of people are joining right now. Please try again in a few minutes.';
    end if;
    insert into waitlist (email, name, source)
    values (e, nullif(left(trim(coalesce(p_name, '')), 80), ''), nullif(left(trim(coalesce(p_source, '')), 80), ''))
    returning * into r;
    is_new := true;
  end if;

  if not exists (select 1 from waitlist_hook where id = 1) then
    return 'joined';
  end if;
  if r.code_sent_at is not null and r.code_sent_at > now() - interval '45 seconds' then
    return 'sent';
  end if;
  if r.sends_since is null or r.sends_since < now() - interval '1 hour' then
    r.sends := 0;
    r.sends_since := now();
  end if;
  if r.sends >= 5 then
    raise exception 'We have sent several codes already. Please check your inbox or try again in an hour.';
  end if;

  new_code := lpad(floor(random() * 1000000)::int::text, 6, '0');
  update waitlist
  set code = new_code, code_sent_at = now(), code_tries = 0, sends = r.sends + 1, sends_since = r.sends_since
  where id = r.id;

  if not waitlist_notify(jsonb_build_object(
    'action', case when is_new then 'joined' else 'resend' end,
    'email', e,
    'source', coalesce(r.source, ''),
    'created_at', to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC',
    'code', new_code
  )) then
    return 'joined';
  end if;
  return 'sent';
end $$;

revoke all on function join_waitlist(text, text, text) from public;
grant execute on function join_waitlist(text, text, text) to anon, authenticated;

-- Returns 'verified', 'wrong', 'expired' (older than 15 minutes), 'locked' (five wrong tries) or
-- 'missing' (no code was sent to this address).
create or replace function verify_waitlist(p_email text, p_code text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
  r waitlist;
begin
  select * into r from waitlist where lower(email) = e;
  if not found or (r.code is null and r.verified_at is null) then
    return 'missing';
  end if;
  if r.verified_at is not null then
    return 'verified';
  end if;
  if r.code_tries >= 5 then
    return 'locked';
  end if;
  if r.code_sent_at < now() - interval '15 minutes' then
    return 'expired';
  end if;
  if regexp_replace(coalesce(p_code, ''), '\D', '', 'g') <> r.code then
    update waitlist set code_tries = code_tries + 1 where id = r.id;
    return 'wrong';
  end if;
  update waitlist set verified_at = now(), code = null where id = r.id;
  perform waitlist_notify(jsonb_build_object(
    'action', 'verified',
    'email', e,
    'at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC'
  ));
  return 'verified';
end $$;

revoke all on function verify_waitlist(text, text) from public;
grant execute on function verify_waitlist(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Sharing. Two kinds, both read-only for the other person:
--   couple          two people see each other's money, read-only, both ways (expenses, plan, loans, savings)
--   accountability  the owner lets one partner see everything, read-only (one way)
-- Nobody can read or change this table directly; everything goes through the functions below, which check
-- who is asking. The app's own screens keep reading only the signed-in person's rows.
create table if not exists shares (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('couple', 'accountability')),
  invite_email text not null,
  viewer_id uuid references auth.users(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  status text not null default 'pending' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);
create unique index if not exists shares_owner_kind_email on shares (owner_id, kind, lower(invite_email));
alter table shares enable row level security;
revoke all on shares from anon, authenticated;

-- When the person who accepted ticked that they agree to the Terms of Use and the Privacy Policy.
alter table shares add column if not exists terms_at timestamptz;

-- What the bell on Home shows: invites sent, received, accepted, declined, and sharing that was stopped.
-- Someone invited before they have an account is known only by email, until they sign in with it.
-- Like shares, nobody reads or changes this directly; everything goes through functions.
create table if not exists notices (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  email text,
  kind text not null check (kind in ('sent', 'invited', 'accepted', 'you_accepted', 'declined', 'shared_back', 'stopped')),
  share_id bigint not null,
  share_kind text not null,
  other_id uuid references auth.users(id) on delete cascade,
  other_email text,
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  check (user_id is not null or email is not null)
);
-- 'news' is a note from us to one person, such as the answer to their feedback. With a share_kind it opens the Partner page.
alter table notices add column if not exists title text;
alter table notices add column if not exists body text;
alter table notices alter column share_id drop not null;
alter table notices alter column share_kind drop not null;
alter table notices drop constraint if exists notices_kind_check;
alter table notices add constraint notices_kind_check check (
  (kind in ('sent', 'invited', 'accepted', 'you_accepted', 'declined', 'shared_back', 'stopped') and share_id is not null and share_kind is not null)
  or (kind = 'news' and title is not null and body is not null));
create index if not exists notices_user on notices (user_id, id desc);
create index if not exists notices_email on notices (lower(email)) where user_id is null;
create index if not exists notices_share on notices (share_id);
alter table notices enable row level security;
revoke all on notices from anon, authenticated;

-- Invite emails go through the same Apps Script as the waiting list, once it knows how to send them.
alter table waitlist_hook add column if not exists invites boolean not null default false;

create or replace function share_me_email() returns text
language sql stable security definer set search_path = public as $$
  select lower(email) from auth.users where id = auth.uid()
$$;
revoke all on function share_me_email() from public, anon, authenticated;

create or replace function share_person(uid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'name', coalesce(nullif(trim(u.raw_user_meta_data->>'name'), ''), split_part(u.email, '@', 1)))
  from auth.users u where u.id = uid
$$;
revoke all on function share_person(uuid) from public, anon, authenticated;

-- True when the signed-in person may see `owner`'s data ('summary' or 'full'; both kinds currently allow both).
create or replace function share_can_view(owner uuid, level text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from shares s where s.status = 'active' and (
      (s.kind = 'accountability' and s.owner_id = owner and s.viewer_id = auth.uid())
      or (s.kind = 'couple' and (
        (s.owner_id = owner and s.viewer_id = auth.uid()) or (s.owner_id = auth.uid() and s.viewer_id = owner)))
    )
  )
$$;
revoke all on function share_can_view(uuid, text) from public, anon, authenticated;

-- Invite someone by email. Returns 'sent' (an email is on its way) or 'saved' (share the link yourself).
create or replace function invite_share(p_email text, p_kind text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  e text := lower(trim(coalesce(p_email, '')));
  row shares;
  link text;
  sent boolean := false;
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  if not exists (select 1 from app_members where user_id = me) then raise exception 'You need an invite code first.'; end if;
  if p_kind not in ('couple', 'accountability') then raise exception 'Unknown kind of sharing.'; end if;
  if char_length(e) > 254 or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please enter a valid email address.'; end if;
  if e = share_me_email() then raise exception 'That is your own email address.'; end if;
  if p_kind = 'couple' and exists (select 1 from shares where kind = 'couple' and status = 'active' and (owner_id = me or viewer_id = me)) then
    raise exception 'You already share with a partner. Remove that first to invite someone else.';
  end if;
  if (select count(*) from shares where owner_id = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You have sent a lot of invites today. Please try again tomorrow.';
  end if;
  insert into shares (owner_id, kind, invite_email) values (me, p_kind, e)
  on conflict (owner_id, kind, lower(invite_email)) do update set created_at = now()
  returning * into row;
  if row.status = 'active' then raise exception 'You already share with this person.'; end if;
  -- Inviting the same person again replaces the earlier pair of notices. Your own action is not news to you.
  delete from notices where share_id = row.id;
  insert into notices (user_id, kind, share_id, share_kind, other_email, seen_at) values (me, 'sent', row.id, p_kind, e, now());
  insert into notices (email, kind, share_id, share_kind, other_id) values (e, 'invited', row.id, p_kind, me);
  link := 'https://faithfulportion.site/app/?invite=' || row.token;
  if exists (select 1 from waitlist_hook where id = 1 and invites) then
    sent := waitlist_notify(jsonb_build_object(
      'action', 'invite', 'email', e, 'kind', p_kind, 'link', link,
      'from_name', share_person(me)->>'name', 'from_email', share_person(me)->>'email'));
  end if;
  return jsonb_build_object('id', row.id, 'status', case when sent then 'sent' else 'saved' end, 'link', link);
end $$;
revoke all on function invite_share(text, text) from public, anon;
grant execute on function invite_share(text, text) to authenticated;

-- What an invite link is for, so the app can ask "Accept?" before anything is shared.
create or replace function share_invite_info(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare row shares;
begin
  select * into row from shares where token = p_token;
  if not found then return null; end if;
  return jsonb_build_object('kind', row.kind, 'status', row.status, 'from', share_person(row.owner_id),
    'for_me', lower(row.invite_email) = share_me_email(), 'invite_email', row.invite_email);
end $$;
revoke all on function share_invite_info(text) from public, anon;
grant execute on function share_invite_info(text) to authenticated;

create or replace function accept_share(p_token text)
returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); row shares;
begin
  select * into row from shares where token = p_token for update;
  if not found then raise exception 'This invite is no longer valid. Ask for a new one.'; end if;
  if row.status = 'active' then
    if row.viewer_id = me then return row.kind; end if;
    raise exception 'This invite has already been used.';
  end if;
  if lower(row.invite_email) <> share_me_email() then
    raise exception 'This invite was sent to %. Sign in with that email to accept it.', row.invite_email;
  end if;
  if row.owner_id = me then raise exception 'You cannot accept your own invite.'; end if;
  if row.kind = 'couple' and exists (select 1 from shares where kind = 'couple' and status = 'active'
      and (owner_id in (me, row.owner_id) or viewer_id in (me, row.owner_id))) then
    raise exception 'One of you already shares with a partner.';
  end if;
  update shares set viewer_id = me, status = 'active', accepted_at = now() where id = row.id;
  delete from notices where share_id = row.id;
  insert into notices (user_id, kind, share_id, share_kind, other_id) values (row.owner_id, 'accepted', row.id, row.kind, me);
  insert into notices (user_id, kind, share_id, share_kind, other_id, seen_at) values (me, 'you_accepted', row.id, row.kind, row.owner_id, now());
  return row.kind;
end $$;
revoke all on function accept_share(text) from public, anon;
grant execute on function accept_share(text) to authenticated;

-- Accepting from the invite pop-up, where the box for the terms has to be ticked. (accept_share stays for apps still
-- open on an older version.)
create or replace function accept_invite(p_token text, p_agree boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if p_agree is not true then raise exception 'Please agree to the Terms of Use and Privacy Policy first.'; end if;
  k := accept_share(p_token);
  update shares set terms_at = coalesce(terms_at, now()) where token = p_token and viewer_id = auth.uid();
  return k;
end $$;
revoke all on function accept_invite(text, boolean) from public, anon;
grant execute on function accept_invite(text, boolean) to authenticated;

-- An accountability partner lets the person they look after see their money too. Only they can switch this on, for
-- someone who already shares with them; it is an ordinary share of their own, so either side can stop it.
create or replace function share_back(p_owner uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mine bigint;
begin
  if not exists (select 1 from shares where kind = 'accountability' and status = 'active' and owner_id = p_owner and viewer_id = me) then
    raise exception 'They need to share with you first.';
  end if;
  insert into shares (owner_id, kind, invite_email, viewer_id, status, accepted_at)
  select me, 'accountability', lower(u.email), u.id, 'active', now() from auth.users u where u.id = p_owner
  on conflict (owner_id, kind, lower(invite_email)) do update set viewer_id = excluded.viewer_id, status = 'active', accepted_at = coalesce(shares.accepted_at, now())
  returning id into mine;
  delete from notices where share_id = mine;
  insert into notices (user_id, kind, share_id, share_kind, other_id) values (p_owner, 'shared_back', mine, 'accountability', me);
end $$;
revoke all on function share_back(uuid) from public, anon;
grant execute on function share_back(uuid) to authenticated;

-- Stop sharing (either side) or decline an invite sent to you.
create or replace function remove_share(p_id bigint)
returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); row shares;
begin
  delete from shares where id = p_id and (owner_id = me or viewer_id = me
    or (status = 'pending' and lower(invite_email) = share_me_email())) returning * into row;
  if not found then return; end if;
  delete from notices where share_id = row.id;
  if row.status = 'active' then
    insert into notices (user_id, kind, share_id, share_kind, other_id)
    values (case when row.owner_id = me then row.viewer_id else row.owner_id end, 'stopped', row.id, row.kind, me);
  elsif row.owner_id <> me then
    insert into notices (user_id, kind, share_id, share_kind, other_id) values (row.owner_id, 'declined', row.id, row.kind, me);
  end if;
end $$;
revoke all on function remove_share(bigint) from public, anon;
grant execute on function remove_share(bigint) to authenticated;

-- The bell: the newest notices for the signed-in person. An invite still waiting comes with its token, to open it.
-- Apps from before 'news' existed do not ask for it (p_news) and are not sent it.
drop function if exists my_notices();
create or replace function my_notices(p_news boolean default false)
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) from (
    select jsonb_build_object('id', n.id, 'kind', n.kind, 'share_kind', n.share_kind, 'created_at', n.created_at, 'seen', n.seen_at is not null,
      'title', n.title, 'body', n.body,
      'name', coalesce(share_person(n.other_id)->>'name', n.other_email),
      'token', case when n.kind = 'invited' then (select s.token from shares s where s.id = n.share_id and s.status = 'pending') end) as x
    from notices n
    where (n.user_id = auth.uid() or (n.user_id is null and lower(n.email) = share_me_email())) and (p_news or n.kind <> 'news')
    order by n.id desc limit 30
  ) q
$$;
revoke all on function my_notices(boolean) from public, anon;
grant execute on function my_notices(boolean) to authenticated;

-- The bell was opened: everything up to the newest one on the screen is read.
create or replace function notices_seen(p_upto bigint)
returns void
language sql security definer set search_path = public as $$
  update notices set seen_at = now()
  where seen_at is null and id <= p_upto and (user_id = auth.uid() or (user_id is null and lower(email) = share_me_email()))
$$;
revoke all on function notices_seen(bigint) from public, anon;
grant execute on function notices_seen(bigint) to authenticated;

-- Invites from before the bell worked. (Sharing back is made already accepted, so both times are the same.)
insert into notices (user_id, kind, share_id, share_kind, other_email, created_at, seen_at)
  select owner_id, 'sent', id, kind, lower(invite_email), created_at, now() from shares s
  where status = 'pending' and not exists (select 1 from notices n where n.share_id = s.id);
insert into notices (email, kind, share_id, share_kind, other_id, created_at)
  select lower(invite_email), 'invited', id, kind, owner_id, created_at from shares s
  where status = 'pending' and not exists (select 1 from notices n where n.share_id = s.id and n.kind = 'invited');
insert into notices (user_id, kind, share_id, share_kind, other_id, created_at)
  select owner_id, 'accepted', id, kind, viewer_id, accepted_at from shares s
  where status = 'active' and accepted_at > created_at and viewer_id is not null and not exists (select 1 from notices n where n.share_id = s.id);

-- Everything the signed-in person shares, is shared with, or is invited to.
create or replace function my_shares()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', s.id, 'kind', s.kind, 'status', s.status, 'created_at', s.created_at,
      'role', case when s.owner_id = auth.uid() then 'owner' when s.viewer_id = auth.uid() then 'viewer' else 'invited' end,
      'invite_email', s.invite_email,
      'token', case when s.viewer_id is null and lower(s.invite_email) = share_me_email() then s.token end,
      'link', case when s.owner_id = auth.uid() and s.status = 'pending' then 'https://faithfulportion.site/app/?invite=' || s.token end,
      'other', case when s.owner_id = auth.uid() then share_person(s.viewer_id) else share_person(s.owner_id) end) as x
    from shares s
    where s.owner_id = auth.uid() or s.viewer_id = auth.uid() or (s.status = 'pending' and lower(s.invite_email) = share_me_email())
  ) q
$$;
revoke all on function my_shares() from public, anon;
grant execute on function my_shares() to authenticated;

-- Month summary (totals and plan) for a couple partner or an accountability partner.
create or replace function shared_summary(p_owner uuid, p_month text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m_start date := to_date(p_month || '-01', 'YYYY-MM-DD');
  m_end date := (to_date(p_month || '-01', 'YYYY-MM-DD') + interval '1 month')::date;
  result jsonb;
begin
  if not share_can_view(p_owner, 'summary') then raise exception 'You do not have access to this.'; end if;
  with reimb as (
    select c.id from categories c where c.user_id = p_owner and (c.reimbursable or exists (
      select 1 from categories p where p.id = c.parent_id and p.user_id = p_owner and p.reimbursable))
  ), ex as (
    select e.* from expenses e where e.user_id = p_owner and e.date >= m_start and e.date < m_end
      and e.category_id not in (select id from reimb)
  ), tops as (
    select coalesce(p.id, c.id) as id, coalesce(p.name, c.name) as name, coalesce(p.icon, c.icon) as icon, sum(e.amount) as total
    from ex e join categories c on c.id = e.category_id and c.user_id = p_owner
    left join categories p on p.id = c.parent_id and p.user_id = p_owner
    group by 1, 2, 3
  ), plan as (
    select b.name, b.amount, b.sort_order,
      coalesce((select sum(e.amount) from ex e join categories c on c.id = e.category_id and c.user_id = p_owner
        where c.id = any(b.category_ids) or c.parent_id = any(b.category_ids)), 0) as spent
    from budget_items b where b.user_id = p_owner and (
      (not b.recurring and b.start_month = p_month)
      or (b.recurring and (b.start_month is null or b.start_month <= p_month) and (b.end_month is null or b.end_month >= p_month)))
  )
  select jsonb_build_object(
    'person', share_person(p_owner),
    'month', p_month,
    'currency', (select currency from app_settings where user_id = p_owner and id = 'app'),
    'giving_percent', (select giving_percent from app_settings where user_id = p_owner and id = 'app'),
    'saving_percent', (select saving_percent from app_settings where user_id = p_owner and id = 'app'),
    'income', coalesce((select sum(amount) from incomes where user_id = p_owner and date >= m_start and date < m_end
      and lower(trim(source)) not like 'reimbursement%'), 0),
    'spent', coalesce((select sum(amount) from ex), 0),
    'by_type', (select coalesce(jsonb_object_agg(type, total), '{}'::jsonb) from (select type, sum(amount) total from ex group by type) t),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'icon', icon, 'total', total) order by total desc), '[]'::jsonb) from tops),
    'plan', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'amount', amount, 'spent', spent) order by sort_order), '[]'::jsonb) from plan),
    'level', case when share_can_view(p_owner, 'full') then 'full' else 'summary' end
  ) into result;
  return result;
end $$;
revoke all on function shared_summary(uuid, text) from public, anon;
grant execute on function shared_summary(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Encrypted records. Amounts, names, notes and everything else in vault_columns() are locked in the app before
-- they are sent (src/lib/vaultFetch.ts) and kept here only as scrambled text in `enc`. Each person's key is in
-- Supabase Vault, encrypted there with a key that is not in the database, and is given out only by vault_open().
-- Someone browsing these tables, or a copy of them, sees nothing private. What stays readable: the date of an
-- entry, which rows belong together, their order, and whether something is archived or closed.
-- IMPORTANT: never delete secrets named 'records-key:…' in Vault, and move them too if the project is ever moved.
-- Without its key, a person's data is gone for good.
-- ---------------------------------------------------------------------------
create extension if not exists supabase_vault with schema vault;

create or replace function vault_columns(t text) returns text[]
language sql immutable as $$
  select case t
    when 'expenses' then array['amount','type','payment_method','notes','bank_ref','pleases_god','reimbursed']
    when 'categories' then array['name','icon','color','default_type','reimbursable']
    when 'payment_accounts' then array['label','type','bank_name','last4','icon','interest_rate','credit_limit','statement_day','due_day']
    when 'app_settings' then array['giving_percent','saving_percent','pause_threshold','photo']
    when 'incomes' then array['amount','source','notes','bank_ref']
    when 'loans' then array['name','kind','principal','paid','emi','interest_rate','tenure_months','emis_paid','schedule','next_due_date','notes']
    when 'budgets' then array['monthly_limit']
    when 'budget_items' then array['name','amount']
    when 'savings_plans' then array['name','kind','institution','target','monthly','opening','interest_rate','start_date','maturity_date','notes']
    when 'reflections' then array['gratitude','improve','commitment']
    when 'splits' then array['data']
  end
$$;

-- One per person: which Vault secret is their key, and whether their records are fully encrypted. Reached only
-- through the functions below.
create table if not exists vault_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  secret_id uuid,
  sealed_at timestamptz,            -- set once nothing readable is left; from then on only locked rows are accepted
  created_at timestamptz not null default now()
);
alter table vault_keys enable row level security;
revoke all on vault_keys from anon, authenticated;

-- Internal: a person's key. Never callable through the API.
create or replace function vault_key_of(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select d.decrypted_secret from vault_keys k join vault.decrypted_secrets d on d.id = k.secret_id where k.user_id = p_user
$$;
revoke all on function vault_key_of(uuid) from public, anon, authenticated;

-- Which days each person opened the app, for the admin panel's counts: the day only, nothing about what they did.
do $$
begin
  if to_regclass('public.member_days') is null then
    create table member_days (
      user_id uuid not null references auth.users(id) on delete cascade,
      day date not null default current_date,
      primary key (user_id, day)
    );
    -- Before this was counted: the days they added an expense.
    insert into member_days (user_id, day) select distinct user_id, created_at::date from expenses where user_id is not null and created_at is not null;
  end if;
end $$;
alter table member_days enable row level security;
revoke all on member_days from anon, authenticated;

-- The signed-in person's own key, made the first time they ask.
create or replace function vault_open() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k vault_keys; secret text;
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  -- Invite only (see invite_codes at the end). Someone a member asked to share with is let in by that.
  if not exists (select 1 from app_members where user_id = me) then
    if not exists (select 1 from shares where lower(invite_email) = share_me_email()) then raise exception 'invite_needed'; end if;
    insert into app_members (user_id, code) values (me, 'shared') on conflict do nothing;
  end if;
  insert into member_days (user_id) values (me) on conflict do nothing;
  insert into vault_keys (user_id) values (me) on conflict do nothing;
  select * into k from vault_keys where user_id = me for update;
  if k.secret_id is null then
    -- 32 random bytes.
    k.secret_id := vault.create_secret(
      encode(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 'base64'),
      'records-key:' || me, 'Opens this person''s records. Never delete.');
    update vault_keys set secret_id = k.secret_id where user_id = me;
  end if;
  secret := vault_key_of(me);
  -- Never carry on without the key: a new one could not open what is already locked.
  if secret is null then raise exception 'The key for this account is missing.'; end if;
  return jsonb_build_object('key', secret, 'sealed', k.sealed_at is not null);
end $$;
revoke all on function vault_open() from public, anon;

-- An app left open and looked at again on a later day counts as used that day too.
create or replace function seen_today() returns void
language sql security definer set search_path = public as $$
  insert into member_days (user_id) select user_id from app_members where user_id = auth.uid() on conflict do nothing
$$;
revoke all on function seen_today() from public, anon;
grant execute on function seen_today() to authenticated;

grant execute on function vault_open() to authenticated;

do $$
declare t text; c text;
begin
  foreach t in array array[
    'categories', 'payment_accounts', 'expenses', 'app_settings', 'incomes',
    'loans', 'budgets', 'budget_items', 'savings_plans', 'reflections'
  ] loop
    execute format('alter table %I add column if not exists enc text', t);
    -- The readable columns are empty in an encrypted row.
    foreach c in array vault_columns(t) loop
      if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = c and is_nullable = 'NO') then
        execute format('alter table %I alter column %I drop not null', t, c);
      end if;
    end loop;
  end loop;
end $$;

-- Runs on every save. Encrypted account: refuse a row without `enc`, and empty the readable columns whatever was
-- sent. Account being encrypted: a change to a readable column makes the locked copy out of date, so drop it.
create or replace function vault_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare empty jsonb; sealed boolean;
begin
  select sealed_at is not null into sealed from vault_keys where user_id = new.user_id;
  if sealed is null then
    -- (Unchanged locked rows are let through: deleting an account touches them after its key is gone.)
    if new.enc is not null and (tg_op = 'INSERT' or new.enc is distinct from old.enc) then
      raise exception 'This account has no encryption key yet.';
    end if;
    return new;
  end if;
  if sealed then
    if new.enc is null then raise exception 'This account is encrypted. Please refresh the app to get the latest version.'; end if;
    select jsonb_object_agg(x, null) into empty from unnest(vault_columns(tg_table_name)) x;
    return jsonb_populate_record(new, empty);
  end if;
  if tg_op = 'UPDATE' and new.enc is not distinct from old.enc and exists (
    select 1 from unnest(vault_columns(tg_table_name)) x where to_jsonb(new)->x is distinct from to_jsonb(old)->x
  ) then
    new.enc := null;
  end if;
  return new;
end $$;
revoke all on function vault_guard() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'categories', 'payment_accounts', 'expenses', 'app_settings', 'incomes',
    'loans', 'budgets', 'budget_items', 'savings_plans', 'reflections'
  ] loop
    execute format('drop trigger if exists vault_guard on %I', t);
    execute format('create trigger vault_guard before insert or update on %I for each row execute function vault_guard()', t);
  end loop;
end $$;

-- Step 1 of encrypting an existing account: store locked copies next to the readable ones. Nothing is removed.
create or replace function vault_store(p_table text, p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n integer;
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  if vault_columns(p_table) is null then raise exception 'Unknown table.'; end if;
  if not exists (select 1 from vault_keys where user_id = me and sealed_at is null) then raise exception 'Not being encrypted.'; end if;
  execute format('update %I t set enc = r.enc from jsonb_to_recordset($1) as r(id text, enc text) where t.id = r.id and t.user_id = $2 and r.enc is not null', p_table)
    using p_rows, me;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function vault_store(text, jsonb) from public, anon;
grant execute on function vault_store(text, jsonb) to authenticated;

-- Step 2, after the device has read every locked copy back and checked it: empty the readable columns and delete
-- the readable recovery copies, all at once or not at all. Returns false if something changed meanwhile.
create or replace function vault_finish() returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t text; missing boolean; k vault_keys;
  tables text[] := array['categories', 'payment_accounts', 'expenses', 'app_settings', 'incomes', 'loans', 'budgets', 'budget_items', 'savings_plans', 'reflections', 'splits'];
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  select * into k from vault_keys where user_id = me for update;
  if not found then raise exception 'This account has no encryption key yet.'; end if;
  if k.sealed_at is not null then return true; end if;
  foreach t in array tables loop
    execute format('lock table %I in share row exclusive mode', t);
  end loop;
  foreach t in array tables loop
    execute format('select exists (select 1 from %I where user_id = $1 and enc is null)', t) into missing using me;
    if missing then return false; end if;
  end loop;
  update vault_keys set sealed_at = now() where user_id = me;
  foreach t in array tables loop
    -- The guard empties the readable columns.
    execute format('update %I set enc = enc where user_id = $1', t) using me;
  end loop;
  delete from deleted_rows where row_data->>'user_id' = me::text;
  return true;
end $$;
revoke all on function vault_finish() from public, anon;
grant execute on function vault_finish() to authenticated;

-- Full read-only data for a couple partner or an accountability partner: the last three years plus loans and savings.
-- For an encrypted account the rows are still locked; the viewer's app opens them with `shared_key`.
create or replace function shared_full(p_owner uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since date := (date_trunc('month', now()) - interval '36 months')::date;
begin
  if not share_can_view(p_owner, 'full') then raise exception 'You do not have access to this.'; end if;
  return jsonb_build_object(
    'person', share_person(p_owner),
    'encrypted', exists (select 1 from vault_keys k where k.user_id = p_owner and k.sealed_at is not null),
    'shared_key', vault_key_of(p_owner),
    'settings', (select to_jsonb(st) - 'user_id' from app_settings st where st.user_id = p_owner and st.id = 'app'),
    'categories', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id'), '[]'::jsonb) from categories c where c.user_id = p_owner),
    'payment_accounts', (select coalesce(jsonb_agg(to_jsonb(a) - 'user_id'), '[]'::jsonb) from payment_accounts a where a.user_id = p_owner),
    'expenses', (select coalesce(jsonb_agg(to_jsonb(e) - 'user_id' order by e.date desc, e.created_at desc), '[]'::jsonb) from expenses e where e.user_id = p_owner and e.date >= since),
    'incomes', (select coalesce(jsonb_agg(to_jsonb(i) - 'user_id' order by i.date desc), '[]'::jsonb) from incomes i where i.user_id = p_owner and i.date >= since),
    'loans', (select coalesce(jsonb_agg(to_jsonb(l) - 'user_id'), '[]'::jsonb) from loans l where l.user_id = p_owner),
    'savings_plans', (select coalesce(jsonb_agg(to_jsonb(sp) - 'user_id'), '[]'::jsonb) from savings_plans sp where sp.user_id = p_owner),
    'budget_items', (select coalesce(jsonb_agg(to_jsonb(b) - 'user_id'), '[]'::jsonb) from budget_items b where b.user_id = p_owner)
  );
end $$;
revoke all on function shared_full(uuid) from public, anon;
grant execute on function shared_full(uuid) to authenticated;

-- For the scheduled keep-alive job (.github/workflows/keep-alive.yml): a real database query, so the free
-- plan does not pause, that the public key may run. It returns only 'ok' and reveals nothing.
create or replace function keep_alive()
returns text
language sql stable security definer set search_path = public as $$
  select case when (select count(*) from waitlist) >= 0 then 'ok' else 'ok' end
$$;
revoke all on function keep_alive() from public;
grant execute on function keep_alive() to anon, authenticated;


-- ---------------------------------------------------------------------------------------------------------
-- Split with friends. A split is one bill shared with friends who may not use the app.
--   splits.data        everything about it, locked with the owner's key like their other records (vault_columns)
--   splits.public_enc  only what the friends see (names, shares, the bill), locked with a key that is in the
--                      shared link after '#'; browsers never send that part, so the server cannot read it either
--   split_events       opened / says paid / received / not received, per person in the split
-- Friends open the link without signing in (split_open). They sign in only to say they paid (split_mark_paid),
-- and the owner confirms it in the app.
create table if not exists splits (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb,
  enc text,
  token text not null unique check (token ~ '^[A-Za-z0-9]{8,32}$'),
  public_enc text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists splits_user_idx on splits (user_id);
alter table splits enable row level security;
drop policy if exists splits_own on splits;
create policy splits_own on splits for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop trigger if exists vault_guard on splits;
create trigger vault_guard before insert or update on splits for each row execute function vault_guard();
drop trigger if exists archive_splits on splits;
create trigger archive_splits before update or delete on splits for each row execute function archive_row();

create table if not exists split_events (
  id bigint generated always as identity primary key,
  split_id text not null references splits(id) on delete cascade,
  person text not null check (char_length(person) between 1 and 40),
  kind text not null check (kind in ('opened', 'paid', 'received', 'not_received')),
  by_user uuid references auth.users(id) on delete set null,
  enc text check (enc is null or char_length(enc) < 4000),   -- locked with the link's key: how they paid, a note
  created_at timestamptz not null default now()
);
create index if not exists split_events_split_idx on split_events (split_id);
create unique index if not exists split_events_opened_once on split_events (split_id, person) where kind = 'opened';
alter table split_events enable row level security;
revoke all on split_events from anon;
drop policy if exists split_events_owner_read on split_events;
create policy split_events_owner_read on split_events for select to authenticated
  using (exists (select 1 from splits s where s.id = split_id and s.user_id = (select auth.uid())));
-- The owner records what they received; friends go through split_mark_paid.
drop policy if exists split_events_owner_add on split_events;
create policy split_events_owner_add on split_events for insert to authenticated
  with check (kind in ('received', 'not_received') and by_user = (select auth.uid())
    and exists (select 1 from splits s where s.id = split_id and s.user_id = (select auth.uid())));

-- A friend opening the link: the locked split and where each person stands. No sign-in needed.
create or replace function split_open(p_token text, p_person text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare s splits; me uuid := auth.uid();
begin
  select * into s from splits where token = p_token;
  if not found then return null; end if;
  if p_person is not null and char_length(p_person) between 1 and 40
     and s.user_id is distinct from me
     and (select count(*) from split_events where split_id = s.id and kind = 'opened') < 50 then
    insert into split_events (split_id, person, kind) values (s.id, p_person, 'opened')
    on conflict (split_id, person) where kind = 'opened' do nothing;
  end if;
  return jsonb_build_object(
    'public_enc', s.public_enc,
    'events', (select coalesce(jsonb_agg(jsonb_build_object(
        'person', e.person, 'kind', e.kind, 'at', e.created_at,
        'mine', me is not null and e.by_user = me,
        'enc', case when me is not null and e.by_user = me then e.enc end) order by e.id), '[]'::jsonb)
      from split_events e where e.split_id = s.id and e.kind <> 'opened'),
    'me', case when me is null then null else share_person(me) end
  );
end $$;
revoke all on function split_open(text, text) from public;
grant execute on function split_open(text, text) to anon, authenticated;

-- A signed-in friend says they paid their share.
create or replace function split_mark_paid(p_token text, p_person text, p_enc text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare s splits; me uuid := auth.uid();
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  select * into s from splits where token = p_token;
  if not found then raise exception 'This split is no longer shared.'; end if;
  if s.user_id = me then raise exception 'This is your own split.'; end if;
  if p_person is null or char_length(p_person) not between 1 and 40 then raise exception 'Please open the link you were sent.'; end if;
  if p_enc is not null and char_length(p_enc) >= 4000 then raise exception 'That note is too long.'; end if;
  if (select count(*) from split_events where split_id = s.id and kind = 'paid' and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Please try again tomorrow.';
  end if;
  insert into split_events (split_id, person, kind, by_user, enc) values (s.id, p_person, 'paid', me, p_enc);
  return true;
end $$;
revoke all on function split_mark_paid(text, text, text) from public, anon;
grant execute on function split_mark_paid(text, text, text) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['splits', 'split_events'] loop
    if not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table %I', t);
    end if;
  end loop;
end $$;

-- Invite only: nobody can make an account without an invite code. The check is here, in the database, so it cannot
-- be skipped by going around the sign-up screen. Make and see codes with: node scripts/invite-codes.mjs
create table if not exists invite_codes (
  code text primary key,                      -- capitals and digits only, see invite_norm()
  label text,                                 -- who it is for, just for you
  max_uses int not null default 1 check (max_uses > 0),
  uses int not null default 0,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
alter table invite_codes enable row level security;
revoke all on invite_codes from anon, authenticated;

-- Who may use the app. Everyone who already had an account when this was added is in.
do $$
begin
  if to_regclass('public.app_members') is null then
    create table app_members (
      user_id uuid primary key references auth.users(id) on delete cascade,
      code text,
      joined_at timestamptz not null default now()
    );
    insert into app_members (user_id) select id from auth.users;
  end if;
end $$;
alter table app_members enable row level security;
revoke all on app_members from anon, authenticated;

-- "abcd-ef0h" and "ABCD EFOH" are the same code: spaces, dashes and capitals do not matter, nor O for 0 or I and L for 1.
create or replace function invite_norm(p_code text) returns text
language sql immutable set search_path = public as $$
  select translate(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'OIL', '011')
$$;
revoke all on function invite_norm(text) from public, anon, authenticated;

-- Makes codes for you. Not reachable through the app.
create or replace function make_invite_codes(p_count int, p_label text default null, p_uses int default 1, p_days int default null)
returns setof invite_codes
language plpgsql security definer set search_path = public as $$
declare i int; j int; b bytea; c text; made invite_codes;
begin
  for i in 1..least(greatest(p_count, 1), 200) loop
    b := sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()));
    c := '';
    for j in 0..7 loop
      c := c || substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', (get_byte(b, j) % 32) + 1, 1);
    end loop;
    insert into invite_codes (code, label, max_uses, expires_at)
    values (c, p_label, p_uses, case when p_days is null then null else now() + make_interval(days => p_days) end)
    returning * into made;
    return next made;
  end loop;
end $$;
revoke all on function make_invite_codes(int, text, int, int) from public, anon, authenticated;

-- Can this code still be used? Also true for the link someone was sent to share with a member.
create or replace function check_invite(p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from invite_codes where code = invite_norm(p_code) and uses < max_uses and (expires_at is null or expires_at > now()))
      or exists (select 1 from shares where token = lower(trim(p_code)) and status = 'pending')
$$;
revoke all on function check_invite(text) from public;
grant execute on function check_invite(text) to anon, authenticated;

-- The email a sharing link was made for, so sign-up can fill it in: only that email can accept it. Needs the whole
-- secret link; an ordinary invite code gives null.
create or replace function invite_email(p_code text) returns text
language sql stable security definer set search_path = public as $$
  select invite_email from shares where token = lower(trim(p_code)) and status = 'pending'
$$;
revoke all on function invite_email(text) from public;
grant execute on function invite_email(text) to anon, authenticated;

-- Internal: uses up one go of a code and lets the person in. False when the code is no good.
create or replace function admit_member(p_user uuid, p_email text, p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare c text := invite_norm(p_code);
begin
  if exists (select 1 from app_members where user_id = p_user) then return true; end if;
  if exists (select 1 from shares where token = lower(trim(p_code)) and status = 'pending' and lower(invite_email) = lower(p_email)) then
    insert into app_members (user_id, code) values (p_user, 'shared') on conflict do nothing;
    return true;
  end if;
  update invite_codes set uses = uses + 1
  where code = c and uses < max_uses and (expires_at is null or expires_at > now());
  if not found then return false; end if;
  insert into app_members (user_id, code) values (p_user, c) on conflict do nothing;
  return true;
end $$;
revoke all on function admit_member(uuid, text, text) from public, anon, authenticated;

-- Runs as each account is made; refusing here stops the account from being made at all.
create or replace function require_invite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if admit_member(new.id, new.email, new.raw_user_meta_data->>'invite_code') then return new; end if;
  -- A friend opening a split link may sign in to mark their share as paid. That does not open the app itself.
  if exists (select 1 from splits where token = new.raw_user_meta_data->>'split') then return new; end if;
  raise exception 'invite_needed';
end $$;
revoke all on function require_invite() from public, anon, authenticated;
drop trigger if exists require_invite on auth.users;
create trigger require_invite after insert on auth.users for each row execute function require_invite();

-- Someone signed in without being let in yet (they only marked a split as paid) enters their code.
create or replace function redeem_invite(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  return admit_member(me, share_me_email(), p_code);
end $$;
revoke all on function redeem_invite(text) from public, anon;
grant execute on function redeem_invite(text) to authenticated;

-- ---------------------------------------------------------------- Admin panel (/admin/)
-- Counts, emails and dates only: nobody's records or amounts are readable here (they are encrypted anyway).
-- Add an admin with: node scripts/add-admin.mjs someone@example.com
create table if not exists admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_hash text,                            -- the password we made for them; until it changes they can only change it
  created_at timestamptz not null default now()
);
alter table admins enable row level security;
revoke all on admins from anon, authenticated;

alter table invite_codes add column if not exists made_by text;
alter table invite_codes add column if not exists for_email text;   -- the person on the wait list it was made for
alter table invite_codes add column if not exists ref text;         -- the affiliate link it belongs to

-- Affiliate links: https://faithfulportion.site/?ref=<slug>
create table if not exists ref_links (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  active boolean not null default true,
  made_by text,
  created_at timestamptz not null default now()
);
alter table ref_links enable row level security;
revoke all on ref_links from anon, authenticated;

-- How many people opened the front page each day, and through which link ('' is no link). Only a count is kept.
create table if not exists site_visits (
  day date not null default current_date,
  ref text not null default '',
  visits int not null default 0,
  primary key (day, ref)
);
alter table site_visits enable row level security;
revoke all on site_visits from anon, authenticated;

create or replace function count_visit(p_ref text default '') returns void
language plpgsql security definer set search_path = public as $$
declare r text := lower(trim(coalesce(p_ref, '')));
begin
  if not exists (select 1 from ref_links where slug = r and active) then r := ''; end if;
  insert into site_visits (day, ref, visits) values (current_date, r, 1)
  on conflict (day, ref) do update set visits = site_visits.visits + 1;
end $$;
revoke all on function count_visit(text) from public;
grant execute on function count_visit(text) to anon, authenticated;

-- Internal: stops anyone who is not an admin, or who has not yet replaced the password they were given.
create or replace function admin_guard() returns text
language plpgsql stable security definer set search_path = public as $$
declare a admins; u auth.users;
begin
  select * into a from admins where user_id = auth.uid();
  if not found then raise exception 'not_admin'; end if;
  select * into u from auth.users where id = a.user_id;
  if a.first_hash is not null and a.first_hash = u.encrypted_password then raise exception 'change_password'; end if;
  return u.email;
end $$;
revoke all on function admin_guard() from public, anon, authenticated;

create or replace function admin_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('admin', a.user_id is not null, 'email', u.email,
    'must_change', a.first_hash is not null and a.first_hash = u.encrypted_password)
  from auth.users u left join admins a on a.user_id = u.id where u.id = auth.uid()
$$;

-- p_days 0 is all time: counted by week, or by month once that is more than two years.
create or replace function admin_overview(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since date := current_date - (least(greatest(p_days, 7), 90) - 1); unit text := 'day'; step interval;
begin
  perform admin_guard();
  if p_days = 0 then
    since := least((select min(created_at)::date from expenses), (select min(created_at)::date from incomes), (select min(day) from member_days),
      (select min(created_at)::date from auth.users), (select min(created_at)::date from waitlist), (select min(day) from site_visits), current_date);
    unit := case when current_date - since > 730 then 'month' else 'week' end;
    since := date_trunc(unit, since)::date;
  end if;
  step := ('1 ' || unit)::interval;
  return jsonb_build_object(
    'members', (select count(*) from app_members),
    'waitlist', (select count(*) from waitlist),
    'waitlist_confirmed', (select count(*) from waitlist where verified_at is not null),
    'active_today', (select count(*) from member_days where day = current_date),
    'active_week', (select count(distinct user_id) from member_days where day > current_date - 7),
    'active_month', (select count(distinct user_id) from member_days where day > current_date - 30),
    -- How many there are, never what is in them.
    'expenses', (select count(*) from expenses),
    'incomes', (select count(*) from incomes),
    'feedback_new', (select count(*) from feedback where done_at is null),
    'codes_left', (select coalesce(sum(max_uses - uses), 0) from invite_codes where expires_at is null or expires_at > now()),
    'visits_since', (select min(day) from site_visits),
    'unit', unit,
    'days', (select jsonb_agg(jsonb_build_object('day', b.d,
        'visits', (select coalesce(sum(visits), 0) from site_visits where day >= b.d and day < b.e),
        'joins', (select count(*) from waitlist where created_at::date >= b.d and created_at::date < b.e),
        'accounts', (select count(*) from app_members m join auth.users u on u.id = m.user_id where u.created_at::date >= b.d and u.created_at::date < b.e),
        'active', (select count(distinct user_id) from member_days where day >= b.d and day < b.e),
        'entries', coalesce(t.n, 0)) order by b.d)
      from (select g::date as d, (g + step)::date as e from generate_series(since::timestamp, current_date::timestamp, step) g) b
      left join (select date_trunc(unit, x.at)::date as day, count(*) as n from (
          select created_at as at from expenses where created_at >= since union all select created_at from incomes where created_at >= since) x
        group by 1) t on t.day = b.d));
end $$;

create or replace function admin_codes() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'uses', c.uses, 'max_uses', c.max_uses,
      'expires_at', c.expires_at, 'created_at', c.created_at, 'made_by', c.made_by, 'for_email', c.for_email, 'ref', c.ref,
      'stopped', c.expires_at is not null and c.expires_at <= now(),
      'used_by', (select coalesce(jsonb_agg(u.email order by m.joined_at), '[]') from app_members m join auth.users u on u.id = m.user_id where m.code = c.code))
      order by c.created_at desc, c.code)
    from invite_codes c), '[]');
end $$;

create or replace function admin_make_codes(p_count int, p_label text default null, p_uses int default 1, p_days int default null)
returns text[]
language plpgsql security definer set search_path = public as $$
declare me text := admin_guard(); made text[];
begin
  if p_count not between 1 and 50 then raise exception 'You can make up to 50 codes at a time.'; end if;
  if p_uses not between 1 and 1000 then raise exception 'A code can be for up to 1,000 people.'; end if;
  if p_days is not null and p_days not between 1 and 365 then raise exception 'Choose between 1 and 365 days.'; end if;
  select array_agg(code) into made from make_invite_codes(p_count, nullif(left(trim(coalesce(p_label, '')), 80), ''), p_uses, p_days);
  update invite_codes set made_by = me where code = any (made);
  return made;
end $$;

create or replace function admin_stop_code(p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  update invite_codes set expires_at = now() where code = p_code and (expires_at is null or expires_at > now());
end $$;

create or replace function admin_links() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(jsonb_build_object('slug', l.slug, 'name', l.name, 'active', l.active, 'created_at', l.created_at,
      'code', (select c.code from invite_codes c where c.ref = l.slug and c.uses < c.max_uses and (c.expires_at is null or c.expires_at > now()) order by c.created_at desc limit 1),
      'visits', (select coalesce(sum(visits), 0) from site_visits where ref = l.slug),
      'joins', (select count(*) from waitlist w where lower(split_part(w.source, ':', 2)) = l.slug),
      'accounts', (select count(*) from app_members m join auth.users u on u.id = m.user_id
        where exists (select 1 from invite_codes c where c.code = m.code and c.ref = l.slug)
           or exists (select 1 from waitlist w where lower(w.email) = lower(u.email) and lower(split_part(w.source, ':', 2)) = l.slug)))
      order by l.created_at desc)
    from ref_links l), '[]');
end $$;

-- With p_people, the link also gets its own invite code for that many people, so they can skip the wait list.
create or replace function admin_make_link(p_name text, p_slug text, p_people int default null) returns text
language plpgsql security definer set search_path = public as $$
declare me text := admin_guard(); c text; s text := lower(trim(coalesce(p_slug, ''))); n text := left(trim(coalesce(p_name, '')), 80);
begin
  if n = '' then raise exception 'Please enter a name.'; end if;
  if s !~ '^[a-z0-9-]{2,40}$' then raise exception 'Use 2 to 40 letters, numbers or dashes for the link.'; end if;
  if p_people is not null and p_people not between 1 and 1000 then raise exception 'A link can let in up to 1,000 people.'; end if;
  if exists (select 1 from ref_links where slug = s) then raise exception 'There is already a link ending in %.', s; end if;
  insert into ref_links (slug, name, made_by) values (s, n, me);
  if p_people is not null then
    select code into c from make_invite_codes(1, n, p_people);
    update invite_codes set ref = s, made_by = me where code = c;
  end if;
  return s;
end $$;

-- Turning a link off stops counting it and stops its invite code. What it already brought in is kept.
create or replace function admin_set_link(p_slug text, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  update ref_links set active = p_active where slug = p_slug;
  if not p_active then update invite_codes set expires_at = now() where ref = p_slug and (expires_at is null or expires_at > now()); end if;
end $$;

create or replace function admin_waitlist() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'email', w.email, 'created_at', w.created_at,
      'confirmed', w.verified_at is not null, 'ref', nullif(split_part(coalesce(w.source, ''), ':', 2), ''),
      'code', (select c.code from invite_codes c where lower(c.for_email) = lower(w.email) and c.uses < c.max_uses and (c.expires_at is null or c.expires_at > now()) order by c.created_at desc limit 1),
      'joined', exists (select 1 from app_members m join auth.users u on u.id = m.user_id where lower(u.email) = lower(w.email)))
      order by w.created_at desc)
    from waitlist w), '[]');
end $$;

-- A code for one person on the wait list; asking again gives the same one while it is unused.
create or replace function admin_invite_waiting(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare me text := admin_guard(); w waitlist; c text;
begin
  select * into w from waitlist where id = p_id for update;
  if not found then raise exception 'That person is no longer on the list.'; end if;
  select code into c from invite_codes where lower(for_email) = lower(w.email) and uses < max_uses and (expires_at is null or expires_at > now()) limit 1;
  if c is null then
    select code into c from make_invite_codes(1, w.email);
    update invite_codes set for_email = w.email, made_by = me where code = c;
  end if;
  return c;
end $$;

create or replace function admin_people() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'name', u.raw_user_meta_data->>'name', 'created_at', u.created_at,
      'member', m.user_id is not null, 'admin', exists (select 1 from admins a where a.user_id = u.id),
      'via', case when m.code = 'shared' then 'Shared by a member' else (select coalesce(c.label, 'Invite code') from invite_codes c where c.code = m.code) end,
      'last_day', (select max(day) from member_days d where d.user_id = u.id),
      'days_30', (select count(*) from member_days d where d.user_id = u.id and day > current_date - 30))
      order by u.created_at desc)
    from auth.users u left join app_members m on m.user_id = u.id), '[]');
end $$;

create or replace function admin_feedback() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'message', f.message, 'created_at', f.created_at,
      'done', f.done_at is not null, 'from', f.app_version, 'email', u.email, 'name', u.raw_user_meta_data->>'name') order by f.id desc)
    from feedback f left join auth.users u on u.id = f.user_id), '[]');
end $$;

create or replace function admin_set_feedback(p_id bigint, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  update feedback set done_at = case when p_done then now() end where id = p_id;
end $$;

create or replace function admin_activity() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.at desc) from (
    select * from (
      select 'account' as kind, u.created_at as at, u.email::text as who, null::text as detail from auth.users u join app_members m on m.user_id = u.id
      union all select 'waitlist', w.created_at, w.email, nullif(split_part(coalesce(w.source, ''), ':', 2), '') from waitlist w
      union all select 'code', min(c.created_at), c.made_by, count(*)::text || case when count(*) = 1 then ' code' else ' codes' end || coalesce(' for ' || c.label, '')
        from invite_codes c where c.made_by is not null group by c.made_by, c.label, c.created_at
      union all select 'link', l.created_at, l.made_by, l.name from ref_links l
      union all select 'feedback', f.created_at, u.email, f.message from feedback f left join auth.users u on u.id = f.user_id
    ) e order by e.at desc limit 150) x), '[]');
end $$;

-- ---------------------------------------------------------------- Product board (/prod-progress/)
-- What is requested, planned, in progress and released. Admins only, like the admin panel.
create table if not exists board_tasks (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 140),
  details text check (char_length(details) <= 4000),
  area text check (char_length(area) <= 40),
  status text not null default 'requested' check (status in ('requested', 'planned', 'doing', 'released')),
  released_on date,
  made_by uuid references auth.users(id) on delete set null,
  feedback_id bigint references feedback(id) on delete set null,  -- the note from a user it came from
  seed text unique,                                               -- set on the ones listed below
  removed_at timestamptz,                                         -- taken off the board; the row is kept
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table board_tasks enable row level security;
revoke all on board_tasks from anon, authenticated;

create or replace function admin_board() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'details', t.details, 'area', t.area, 'status', t.status,
      'released_on', t.released_on, 'feedback_id', t.feedback_id, 'created_at', t.created_at, 'updated_at', t.updated_at,
      'by', coalesce(nullif(u.raw_user_meta_data->>'name', ''), split_part(u.email, '@', 1)))
      order by t.released_on desc nulls first, t.updated_at desc, t.id desc)
    from board_tasks t left join auth.users u on u.id = t.made_by where t.removed_at is null), '[]');
end $$;

-- Adds a task (p_id null) or changes one. The release date is the day it first reaches Released.
create or replace function admin_save_task(p_id bigint, p_title text, p_details text, p_area text, p_status text, p_feedback bigint default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare made bigint; t text := trim(coalesce(p_title, '')); d text := nullif(trim(coalesce(p_details, '')), ''); a text := nullif(trim(coalesce(p_area, '')), '');
begin
  perform admin_guard();
  if t = '' then raise exception 'Give it a title.'; end if;
  if char_length(t) > 140 then raise exception 'Keep the title under 140 letters.'; end if;
  if char_length(d) > 4000 then raise exception 'Keep the details under 4,000 letters.'; end if;
  if p_id is null then
    insert into board_tasks (title, details, area, status, released_on, made_by, feedback_id)
    values (t, d, a, p_status, case when p_status = 'released' then current_date end, auth.uid(), p_feedback) returning id into made;
  else
    update board_tasks set title = t, details = d, area = a, status = p_status, updated_at = now(),
      released_on = case when p_status = 'released' then coalesce(released_on, current_date) end
    where id = p_id and removed_at is null returning id into made;
    if made is null then raise exception 'This one was removed from the board.'; end if;
  end if;
  return made;
end $$;

create or replace function admin_move_task(p_id bigint, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  update board_tasks set status = p_status, updated_at = now(),
    released_on = case when p_status = 'released' then coalesce(released_on, current_date) end
  where id = p_id and removed_at is null and status <> p_status;
end $$;

create or replace function admin_remove_task(p_id bigint, p_removed boolean default true) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  update board_tasks set removed_at = case when p_removed then now() end where id = p_id;
end $$;

-- What has been released so far. Each is added once; changes made on the board are never overwritten.
-- To list a new release, add a line with its own name in the first column.
insert into board_tasks (seed, title, details, area, status, released_on)
select s.seed, s.title, s.details, s.area, s.status, s.released_on::date from (values
  ('spend-tracking', 'Track what you spend', 'Add an expense with its amount, category and date, and see it in a list.', 'Expenses', 'released', '2026-07-17'),
  ('safe-storage', 'Records kept online', 'Records moved off the phone and into our database, so they are not lost with the device.', 'Accounts', 'released', '2026-07-18'),
  ('dashboard', 'Dashboard with income and loans', 'Income and loans joined expenses, in one overview for phone and desktop.', 'Home', 'released', '2026-11-04'),
  ('stewardship', 'Stewardship: give, save, live', 'First fruits, and how income divides between giving, saving and living.', 'Stewardship', 'released', '2026-11-04'),
  ('budget-plan', 'Monthly budget plan', 'Plan the month line by line and see what is left as you spend.', 'Budgets', 'released', '2026-11-05'),
  ('sub-categories', 'Categories with sub-categories', 'Group spending in more detail, with a search to find a category fast.', 'Expenses', 'released', '2026-11-05'),
  ('reimbursements', 'Reimbursements', 'Mark what someone owes you back, then record the money when it arrives.', 'Expenses', 'released', '2026-11-05'),
  ('statement-import', 'Import a bank statement', 'Read a PDF statement, suggest categories, skip what is already recorded, and review before saving.', 'Expenses', 'released', '2026-11-06'),
  ('bank-cards', 'Bank accounts and cards', 'Debit and credit cards with limits, bills and due dates. The account you use most is picked for you.', 'Accounts', 'released', '2026-11-06'),
  ('loan-schedule', 'Loan repayment schedule', 'Each loan has its own page: rate, months paid, interest left, and a schedule to tick off or upload.', 'Loans', 'released', '2026-11-06'),
  ('debt-free', 'Your debt-free date', 'Loans in order from the smallest balance, with the date you finish and tips to get there sooner.', 'Loans', 'released', '2026-11-06'),
  ('savings-plans', 'Savings plans', 'Deposits, monthly investments and emergency funds, each with a target and progress.', 'Savings', 'released', '2026-11-06'),
  ('necessary', 'Is this expense necessary?', 'A short check while adding an expense, and a kind word or a gentle nudge after.', 'Stewardship', 'released', '2026-11-06'),
  ('budget-months', 'Budgets month by month', 'Lines repeat or count once, and you can plan ahead. Changes never touch past months.', 'Budgets', 'released', '2026-11-07'),
  ('accounts', 'Personal accounts', 'Sign up, sign in, reset a password and delete an account. Each person sees only their own records.', 'Accounts', 'released', '2026-11-16'),
  ('legal', 'Privacy Policy and Terms', 'Written in plain words, and open from sign-up and Settings.', 'Privacy', 'released', '2026-11-16'),
  ('quick-add', 'Quick add', 'Repeat a recent or frequent expense in one tap, with category suggestions from the note.', 'Expenses', 'released', '2026-11-17'),
  ('currency', 'Choose your currency', 'Amounts follow the currency you pick.', 'Settings', 'released', '2026-11-17'),
  ('month-report', 'Month report', 'Save the month as a picture or PDF.', 'Analytics', 'released', '2026-11-17'),
  ('landing', 'Landing page and wait list', 'The public front page with a tour of the app, and a wait list confirmed by a code sent by email.', 'Website', 'released', '2026-11-21'),
  ('domain', 'faithfulportion.site', 'The product has its own address.', 'Website', 'released', '2026-11-21'),
  ('partners', 'Couples and accountability partners', 'Invite someone by email or link. A couple sees the month together; an accountability partner can look but not change.', 'Partners', 'released', '2026-11-21'),
  ('verses', 'Bible verses in the app', 'Modern English, from the Berean Standard Bible.', 'Stewardship', 'released', '2026-11-22'),
  ('brand', 'Name and logo', 'Faithful Portion, with the jar and the growing sprout, on every icon and page.', 'Design', 'released', '2026-11-23'),
  ('phone-app', 'Phone app, first version', 'One app for iPhone and Android, with a web version for testing.', 'Phone app', 'released', '2026-12-01'),
  ('phone-match', 'Phone app matches the web app', 'The phone app follows the web app screen by screen.', 'Phone app', 'released', '2026-12-14'),
  ('encryption', 'Encrypted records', 'Your records are encrypted, so we cannot read them ourselves.', 'Privacy', 'released', '2026-12-15'),
  ('v2-home', 'New look and new Home', 'Green design, a clearer Home with spending against budget, and a new bottom bar.', 'Home', 'released', '2026-12-25'),
  ('v2-settings', 'Settings and Categories rebuilt', null, 'Settings', 'released', '2026-12-25'),
  ('email-codes', 'Sign in with a code by email', 'Email first, then a code, with a password as the other way in.', 'Accounts', 'released', '2026-12-25'),
  ('v2-add', 'Adding expenses and income rebuilt', 'Step by step, with larger choices.', 'Expenses', 'released', '2026-12-25'),
  ('fast-open', 'The app opens at once', 'No more waiting screen each time.', 'Home', 'released', '2026-12-25'),
  ('v2-analytics', 'Analytics rebuilt', 'Overview, Categories and Explore, with search, filters and sharing for the month you choose.', 'Analytics', 'released', '2026-12-26'),
  ('splits', 'Split with friends', 'Split a bill, send each friend a link, and confirm what they have paid. Add friends from your contacts.', 'Splits', 'released', '2026-12-26'),
  ('self-update', 'The Home Screen app updates itself', 'New versions arrive without adding the app again.', 'Phone app', 'released', '2026-12-26'),
  ('tester-fixes', 'Fixes from the first testers', 'Decimals in splits, splits listed with reimbursements, a profile photo, and doubled categories put right.', 'Design', 'released', '2026-12-27'),
  ('sub-category-plus', 'Add a sub-category with +', 'In Settings, and right where you add the expense.', 'Expenses', 'released', '2026-12-28'),
  ('invite-only', 'Invite only', 'A new account needs an invite code.', 'Accounts', 'released', '2026-12-28'),
  ('admin', 'Admin panel', 'Invite codes, affiliate links, the wait list, users and daily counts.', 'Admin', 'released', '2026-12-28'),
  ('fast-signup', 'New accounts are ready faster', null, 'Accounts', 'released', '2026-12-29'),
  ('invite-links', 'Invite links open on Create account', 'The invited email is filled in, and the app says so when the email is a different one.', 'Partners', 'released', '2027-01-01'),
  ('welcome-rupees', 'Easier welcome steps', 'Everyone starts in rupees, and the currency list is easier to use.', 'Accounts', 'released', '2027-01-01'),
  ('share-back', 'Sharing in both directions', 'An accountability partner can let you see theirs too.', 'Partners', 'released', '2027-01-01'),
  ('keyboard-back', 'Better as a Home Screen app', 'Pages fit above the keyboard, and the phone''s Back button goes back.', 'Phone app', 'released', '2027-01-01'),
  ('voice', 'Say an expense', 'Speak it in your own words. It works out the amount, category, type and account, then shows a preview to check.', 'Expenses', 'released', '2027-01-01'),
  ('note-first', 'Note first when adding', 'Then the date, then your most frequent expenses.', 'Expenses', 'released', '2027-01-01'),
  ('desktop', 'Desktop layout', 'Pages use the full width, the sidebar stays, and adding an expense shows a live preview.', 'Design', 'released', '2027-01-01'),
  ('feedback', 'Send feedback from the app', 'On Home, in Settings and in the sidebar.', 'Settings', 'released', '2027-01-01'),
  ('admin-active', 'Active users and transactions', 'Daily, weekly and monthly active users, and how many transactions were added.', 'Admin', 'released', '2027-01-01'),
  ('no-undo', 'No pop-up after adding', 'The undo message no longer appears after an expense or income.', 'Expenses', 'released', '2027-01-01'),
  ('menu', 'Budgets, Savings and Loans in the menu', null, 'Home', 'released', '2027-01-01'),
  ('loan-dues', 'This month''s loan payments on Home', 'Tick a payment to add the expense and mark it paid on the loan.', 'Loans', 'released', '2027-01-01'),
  ('dark', 'Light or Dark', 'Chosen in Settings and remembered on every device you sign in to.', 'Design', 'released', '2027-01-01'),
  ('partner-terms', 'Partner invites with terms', 'The invite comes first, with terms to agree to. Both people are told when it is sent, accepted or declined.', 'Partners', 'released', '2027-01-01'),
  ('board', 'Product board', 'What is requested, planned, in progress and released, with every note from users.', 'Admin', 'released', '2027-01-01'),
  ('partner-loading', 'Partner page no longer gets stuck', 'It loads once, says when the connection is the problem, and has a Try again button. In the phone app, both people in a couple can open each other''s page.', 'Partners', 'released', '2027-01-02'),
  ('overview-all-time', 'All time in the admin overview', 'See every count since the start, week by week.', 'Admin', 'released', '2027-01-02'),
  ('calm-updates', 'The app no longer reloads while you use it', 'A new version waits until you put the app away or open it again.', 'Home', 'released', '2027-01-02'),
  ('voice-phone', 'Say an expense in the phone app', 'Voice entry is in the web app only.', 'Phone app', 'requested', null),
  ('split-share', 'Count only your share of a split', 'The whole bill counts as your spending today.', 'Splits', 'requested', null)
) s(seed, title, details, area, status, released_on)
where not exists (select 1 from board_tasks b where b.seed = s.seed);

do $$
declare f text;
begin
  foreach f in array array['admin_me()', 'admin_overview(int)', 'admin_codes()', 'admin_make_codes(int,text,int,int)', 'admin_stop_code(text)',
    'admin_links()', 'admin_make_link(text,text,int)', 'admin_set_link(text,boolean)', 'admin_waitlist()', 'admin_invite_waiting(bigint)',
    'admin_people()', 'admin_feedback()', 'admin_set_feedback(bigint,boolean)', 'admin_activity()',
    'admin_board()', 'admin_save_task(bigint,text,text,text,text,bigint)', 'admin_move_task(bigint,text)', 'admin_remove_task(bigint,boolean)'] loop
    execute 'revoke all on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;

-- Make the API pick up any new tables and columns straight away.
notify pgrst, 'reload schema';
