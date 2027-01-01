import { useState, type FormEvent, type ReactNode } from 'react'
import clsx from 'clsx'
import { Clock, Link2, Mail, MessageSquare, Plus, Ticket, UserPlus, type LucideIcon } from 'lucide-react'
import { format, isToday, isYesterday, parseISO } from 'date-fns'
import { FEEDBACK_KINDS, type FeedbackKind } from '../lib/feedback'
import { BottomSheet } from '../components/ui/BottomSheet'
import { Button } from '../components/ui/button'
import { api, inviteMessage, joinUrl, refUrl, showCode, type Code, type Feedback, type Happening, type RefLink, type Waiting } from './api'
import { Card, CopyButton, DayChart, Empty, FIELD, Field, Heading, Loaded, Problem, Search, Tag, ago, day, useLoad } from './parts'

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`
const number = (v: string) => (v.trim() === '' ? NaN : Number(v))

/* ------------------------------------------------------------------ Overview */

export function OverviewPage() {
  const [span, setSpan] = useState(30)
  const from = useLoad(() => api.overview(span), String(span))
  const [table, setTable] = useState(false)
  return (
    <>
      <Heading
        title="Overview"
        action={
          <div className="flex gap-1.5" role="group" aria-label="How far back">
            {[7, 30, 90].map((n) => (
              <button key={n} type="button" aria-pressed={span === n} onClick={() => setSpan(n)} className={clsx('h-10 px-4 rounded-full text-[14px] font-semibold', span === n ? 'bg-primary text-onfill' : 'bg-card text-white')}>
                {n} days
              </button>
            ))}
          </div>
        }
      />
      <Loaded from={from}>
        {(o) => (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
              <Tile label="Daily active users" value={o.active_today} note="Opened the app today" />
              <Tile label="Weekly active users" value={o.active_week} note="In the last 7 days" />
              <Tile label="Monthly active users" value={o.active_month} note="In the last 30 days" />
              <Tile label="Transactions entered" value={o.expenses + o.incomes} note={`${plural(o.expenses, 'expense')}, ${o.incomes.toLocaleString()} income`} />
              <Tile label="Users" value={o.members} note="With an account" href="#users" />
              <Tile label="New feedback" value={o.feedback_new} note="Not marked done yet" href="#feedback" />
              <Tile label="On the wait list" value={o.waitlist} note={`${o.waitlist_confirmed} confirmed their email`} href="#waitlist" />
              <Tile label="Places left" value={o.codes_left} note="On your invite codes" href="#codes" />
            </div>
            <div className="grid lg:grid-cols-2 gap-3 lg:[&>*:last-child]:col-span-2">
              <DayChart title="Active users" note="Average a day" days={o.days} of="active" average />
              <DayChart title="Transactions entered" note={`Last ${span} days`} days={o.days} of="entries" />
              <DayChart title="Front page visits" note={o.visits_since ? `Counted since ${day(o.visits_since)}` : 'Counting starts now'} days={o.days} of="visits" />
              <DayChart title="Joined the wait list" note={`Last ${span} days`} days={o.days} of="joins" />
              <DayChart title="New accounts" note={`Last ${span} days`} days={o.days} of="accounts" />
            </div>
            <button type="button" onClick={() => setTable(!table)} aria-expanded={table} className="text-white text-[14px] font-semibold h-11 mt-3">{table ? 'Hide the table' : 'Show as a table'}</button>
            {table && (
              <Card className="overflow-x-auto p-2">
                <table className="w-full text-[14px] text-white tabular-nums">
                  <thead>
                    <tr className="text-secondary text-left">{['Day', 'Visits', 'Wait list', 'Accounts', 'Active users', 'Transactions'].map((h) => <th key={h} scope="col" className="font-medium px-3 py-2">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {[...o.days].reverse().map((d) => (
                      <tr key={d.day} className="border-t border-border">
                        <td className="px-3 py-2 whitespace-nowrap">{format(parseISO(d.day), 'd MMM')}</td>
                        <td className="px-3 py-2">{d.visits}</td>
                        <td className="px-3 py-2">{d.joins}</td>
                        <td className="px-3 py-2">{d.accounts}</td>
                        <td className="px-3 py-2">{d.active}</td>
                        <td className="px-3 py-2">{d.entries}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </>
        )}
      </Loaded>
    </>
  )
}

function Tile({ label, value, note, href }: { label: string; value: number; note?: string; href?: string }) {
  const card = (
    <Card className="p-5 h-full">
      <p className="text-secondary text-[14px] leading-snug">{label}</p>
      <p className="text-white text-[32px] font-semibold leading-tight mt-1">{value.toLocaleString()}</p>
      {note && <p className="text-secondary text-[13px] mt-0.5">{note}</p>}
    </Card>
  )
  return href ? <a href={href} className="block rounded-[22px] transition-opacity duration-[var(--duration-quick)] hover:opacity-75">{card}</a> : card
}

/* ------------------------------------------------------------------ Forms */

/** A sheet with a form: one save at a time, and problems shown in place. */
function FormSheet({ open, onClose, title, save, button, children }: { open: boolean; onClose: () => void; title: string; save: () => Promise<void>; button: string; children: ReactNode }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await save()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <BottomSheet open={open} onClose={onClose} label={title}>
      <h2 className="text-white text-[22px] font-semibold mb-4">{title}</h2>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {children}
        {error && <Problem>{error}</Problem>}
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : button}</Button>
      </form>
    </BottomSheet>
  )
}

/** The code (or codes) just made, ready to send. */
function ReadySheet({ codes, email, onClose }: { codes: string[] | null; email?: string; onClose: () => void }) {
  const one = codes?.length === 1 ? codes[0] : null
  return (
    <BottomSheet open={!!codes} onClose={onClose} label="Ready to send">
      {codes && (
        <>
          <h2 className="text-white text-[22px] font-semibold">{one ? 'Ready to send' : `${codes.length} codes ready`}</h2>
          {email && <p className="text-secondary text-[14px] mt-1 break-words">For {email}. Nothing has been sent yet.</p>}
          {one ? (
            <p className="text-white text-[30px] font-semibold tracking-[0.08em] text-center bg-card rounded-[18px] py-5 my-4">{showCode(one)}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2 my-4">
              {codes.map((c) => <li key={c} className="bg-card rounded-[14px] py-2.5 text-center text-white text-[15px] font-semibold tracking-[0.05em]">{showCode(c)}</li>)}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            {one ? (
              <>
                <CopyButton text={inviteMessage(one)} label="Copy message" />
                <CopyButton text={joinUrl(one)} label="Copy link" />
                {email && (
                  <a href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Your invite to Faithful Portion')}&body=${encodeURIComponent(inviteMessage(one))}`} className="h-10 px-3.5 rounded-full bg-primary text-onfill text-[13px] font-semibold inline-flex items-center gap-2">
                    <Mail size={15} /> Write the email
                  </a>
                )}
              </>
            ) : (
              <CopyButton text={codes.map(showCode).join('\n')} label="Copy all" />
            )}
          </div>
        </>
      )}
    </BottomSheet>
  )
}

/** Asks before something that cannot be undone here. */
function AskSheet({ ask, onClose }: { ask: { title: string; text: string; button: string; run: () => Promise<void> } | null; onClose: () => void }) {
  return (
    <FormSheet open={!!ask} onClose={onClose} title={ask?.title ?? ''} button={ask?.button ?? ''} save={async () => { await ask?.run(); onClose() }}>
      <p className="text-secondary text-[15px] leading-relaxed">{ask?.text}</p>
    </FormSheet>
  )
}

type Ask = Parameters<typeof AskSheet>[0]['ask']

/* ------------------------------------------------------------------ Invite codes */

const codeState = (c: Code) => (c.uses >= c.max_uses ? 'used' : c.stopped ? 'stopped' : 'ready')

export function CodesPage() {
  const from = useLoad(api.codes)
  const [making, setMaking] = useState(false)
  const [count, setCount] = useState('1')
  const [label, setLabel] = useState('')
  const [uses, setUses] = useState('1')
  const [days, setDays] = useState('')
  const [made, setMade] = useState<string[] | null>(null)
  const [ask, setAsk] = useState<Ask>(null)
  const [show, setShow] = useState<'ready' | 'used' | 'stopped'>('ready')

  async function save() {
    const n = number(count), u = number(uses), d = days.trim() ? number(days) : null
    if (![n, u, d ?? 1].every(Number.isInteger)) throw new Error('Please use whole numbers.')
    const codes = await api.makeCodes(n, label, u, d)
    setMaking(false)
    setLabel('')
    setMade(codes)
    from.reload()
  }

  return (
    <>
      <Heading title="Invite codes" sub="Nobody can create an account without one." action={<Button size="md" onClick={() => setMaking(true)}><Plus size={18} /> New code</Button>} />
      <div className="flex gap-1.5 mb-4" role="group" aria-label="Which codes">
        {([['ready', 'Ready'], ['used', 'Used'], ['stopped', 'Stopped']] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={clsx('h-10 px-4 rounded-full text-[14px] font-semibold', show === k ? 'bg-primary text-onfill' : 'bg-card text-white')}>
            {l}{from.data ? ` ${from.data.filter((c) => codeState(c) === k).length}` : ''}
          </button>
        ))}
      </div>
      <Loaded from={from}>
        {(codes) => {
          const list = codes.filter((c) => codeState(c) === show)
          if (!list.length) return <Empty>{show === 'ready' ? 'No codes ready to use. Tap New code to make one.' : 'Nothing here yet.'}</Empty>
          return (
            <ul className="flex flex-col gap-2.5">
              {list.map((c) => (
                <li key={c.code}>
                  <Card className="p-4 flex flex-wrap items-center gap-x-4 gap-y-3">
                    <div className="flex-1 min-w-[200px]">
                      <p className="text-white text-[18px] font-semibold tracking-[0.05em]">{showCode(c.code)}</p>
                      <p className="text-secondary text-[13px] mt-0.5 [overflow-wrap:anywhere]">
                        {[c.label, c.max_uses > 1 || c.uses ? `used ${c.uses} of ${c.max_uses}` : 'for 1 person', c.expires_at && !c.stopped ? `until ${day(c.expires_at)}` : null].filter(Boolean).join(', ')}
                      </p>
                      {c.used_by.length > 0 && <p className="text-white text-[13px] mt-1 [overflow-wrap:anywhere]">{c.used_by.join(', ')}</p>}
                    </div>
                    {show === 'ready' && (
                      <div className="flex flex-wrap gap-1.5">
                        <CopyButton text={inviteMessage(c.code)} label="Message" />
                        <CopyButton text={joinUrl(c.code)} label="Link" />
                        <Button size="sm" variant="ghost" className="h-10 text-danger" onClick={() => setAsk({ title: `Stop ${showCode(c.code)}?`, text: 'Nobody else will be able to use it. People who already joined with it keep their accounts.', button: 'Stop this code', run: async () => { await api.stopCode(c.code); from.reload() } })}>Stop</Button>
                      </div>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          )
        }}
      </Loaded>

      <FormSheet open={making} onClose={() => setMaking(false)} title="New invite code" button="Make it" save={save}>
        <Field label="Who is it for? (optional)" hint="Only you see this."><input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Church small group" className={FIELD} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="How many codes"><input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} className={FIELD} /></Field>
          <Field label="People per code"><input inputMode="numeric" value={uses} onChange={(e) => setUses(e.target.value)} className={FIELD} /></Field>
        </div>
        <Field label="Stops after (days, optional)"><input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} placeholder="Never" className={FIELD} /></Field>
      </FormSheet>
      <ReadySheet codes={made} onClose={() => setMade(null)} />
      <AskSheet ask={ask} onClose={() => setAsk(null)} />
    </>
  )
}

/* ------------------------------------------------------------------ Affiliate links */

const slugOf = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

export function LinksPage() {
  const from = useLoad(api.links)
  const [making, setMaking] = useState(false)
  const [name, setName] = useState('')
  const [slug, setSlug] = useState<string | null>(null)
  const [direct, setDirect] = useState(false)
  const [people, setPeople] = useState('25')
  const [ask, setAsk] = useState<Ask>(null)

  async function save() {
    const n = direct ? number(people) : null
    if (n !== null && !Number.isInteger(n)) throw new Error('Please use a whole number of people.')
    await api.makeLink(name, slug ?? slugOf(name), n)
    setMaking(false)
    setName('')
    setSlug(null)
    setDirect(false)
    from.reload()
  }
  const turnOff = (l: RefLink) =>
    setAsk({
      title: `Turn off ${l.name}?`,
      text: 'Visits through it stop being counted, and its invite code stops working. What it already brought in stays here.',
      button: 'Turn it off',
      run: async () => {
        await api.setLink(l.slug, false)
        from.reload()
      },
    })

  return (
    <>
      <Heading title="Affiliate links" sub="Give someone their own link and see who they bring in." action={<Button size="md" onClick={() => setMaking(true)}><Plus size={18} /> New link</Button>} />
      <Loaded from={from}>
        {(links) =>
          !links.length ? (
            <Empty>No links yet. Tap New link to make the first one.</Empty>
          ) : (
            <ul className="grid lg:grid-cols-2 gap-3">
              {links.map((l) => (
                <li key={l.slug}>
                  <Card className="p-5 h-full flex flex-col gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h2 className="text-white text-[17px] font-semibold [overflow-wrap:anywhere]">{l.name}</h2>
                        {!l.active && <Tag tone="grey">Off</Tag>}
                      </div>
                      <p className="text-secondary text-[13px] mt-0.5 [overflow-wrap:anywhere]">{refUrl(l.slug).replace('https://', '')}</p>
                    </div>
                    <dl className="grid grid-cols-3 gap-2">
                      {([['Visits', l.visits], ['Wait list', l.joins], ['Accounts', l.accounts]] as const).map(([k, v]) => (
                        <div key={k} className="flex flex-col-reverse">
                          <dt className="text-secondary text-[13px]">{k}</dt>
                          <dd className="text-white text-[22px] font-semibold leading-tight">{v.toLocaleString()}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="flex flex-wrap gap-1.5 mt-auto">
                      {l.active ? (
                        <>
                          <CopyButton text={refUrl(l.slug)} label="Wait list link" />
                          {l.code && <CopyButton text={joinUrl(l.code)} label="Sign-up link" />}
                          <Button size="sm" variant="ghost" className="h-10 text-danger" onClick={() => turnOff(l)}>Turn off</Button>
                        </>
                      ) : (
                        <Button size="sm" variant="secondary" className="h-10" onClick={() => api.setLink(l.slug, true).then(from.reload, (e: Error) => window.alert(e.message))}>Turn on again</Button>
                      )}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>

      <FormSheet open={making} onClose={() => setMaking(false)} title="New affiliate link" button="Make the link" save={save}>
        <Field label="Whose link is it?"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Grace Church" className={FIELD} /></Field>
        <Field label="Link ending" hint={`faithfulportion.site/?ref=${(slug ?? slugOf(name)) || '…'}`}>
          <input value={slug ?? slugOf(name)} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40))} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={FIELD} />
        </Field>
        <label className="flex items-start gap-3 text-white text-[15px] font-medium py-1">
          <input type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} className="mt-0.5 w-5 h-5 accent-[#317352] shrink-0" />
          <span>Also make a sign-up link<span className="block text-secondary text-[13px] font-normal">People who use it skip the wait list.</span></span>
        </label>
        {direct && <Field label="How many people can sign up with it"><input inputMode="numeric" value={people} onChange={(e) => setPeople(e.target.value)} className={FIELD} /></Field>}
      </FormSheet>
      <AskSheet ask={ask} onClose={() => setAsk(null)} />
    </>
  )
}

/* ------------------------------------------------------------------ Wait list */

export function WaitlistPage() {
  const from = useLoad(api.waiting)
  const [query, setQuery] = useState('')
  const [ready, setReady] = useState<{ code: string; email: string } | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')

  async function invite(w: Waiting) {
    if (busy !== null) return
    setBusy(w.id)
    setError('')
    try {
      setReady({ code: await api.inviteWaiting(w.id), email: w.email })
      from.reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }
  return (
    <>
      <Heading title="Wait list" sub={from.data ? `${plural(from.data.length, 'person', 'people')}, newest first` : undefined} />
      <Search value={query} onChange={setQuery} label="Search by email" />
      {error && <div className="mb-4"><Problem>{error}</Problem></div>}
      <Loaded from={from}>
        {(all) => {
          const list = all.filter((w) => w.email.toLowerCase().includes(query.trim().toLowerCase()))
          if (!list.length) return <Empty>{all.length ? 'Nobody matches that.' : 'Nobody has joined yet.'}</Empty>
          return (
            <Card>
              <ul className="divide-y divide-border">
                {list.map((w) => (
                  <li key={w.id} className="px-4 md:px-5 py-3 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-[15px] font-semibold [overflow-wrap:anywhere]">{w.email}</p>
                      <p className="text-secondary text-[13px]">{[day(w.created_at), w.ref ? `through ${w.ref}` : null, w.confirmed ? null : 'email not confirmed'].filter(Boolean).join(', ')}</p>
                    </div>
                    {w.joined ? (
                      <Tag tone="green">Has an account</Tag>
                    ) : (
                      <Button size="sm" variant={w.code ? 'secondary' : 'primary'} className="h-10" disabled={busy === w.id} onClick={() => invite(w)}>{w.code ? 'See code' : 'Invite'}</Button>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )
        }}
      </Loaded>
      <ReadySheet codes={ready ? [ready.code] : null} email={ready?.email} onClose={() => setReady(null)} />
    </>
  )
}

/* ------------------------------------------------------------------ Users */

export function UsersPage() {
  const from = useLoad(api.people)
  const [query, setQuery] = useState('')
  return (
    <>
      <Heading title="Users" sub="Who has an account, and how often they open the app. Their records stay private." />
      <Search value={query} onChange={setQuery} label="Search by name or email" />
      <Loaded from={from}>
        {(all) => {
          const list = all.filter((p) => `${p.name ?? ''} ${p.email}`.toLowerCase().includes(query.trim().toLowerCase()))
          if (!list.length) return <Empty>Nobody matches that.</Empty>
          return (
            <Card>
              <ul className="divide-y divide-border">
                {list.map((p) => (
                  <li key={p.email} className="px-4 md:px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <div className="flex-1 min-w-[220px]">
                      <p className="text-white text-[15px] font-semibold [overflow-wrap:anywhere]">{p.name || p.email}</p>
                      <p className="text-secondary text-[13px] [overflow-wrap:anywhere]">{[p.name ? p.email : null, `since ${day(p.created_at)}`, p.via].filter(Boolean).join(', ')}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.admin && <Tag tone="blue">Admin</Tag>}
                      {!p.member && <Tag tone="amber">Split link only</Tag>}
                      <span className="text-secondary text-[13px]">{p.last_day ? `Last opened ${day(p.last_day)}, ${plural(p.days_30, 'day')} in the last 30` : 'No opens counted yet'}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )
        }}
      </Loaded>
    </>
  )
}

/* ------------------------------------------------------------------ Feedback */

const KIND_TAG: Record<FeedbackKind, { tone: 'green' | 'amber' | 'blue'; label: string }> = {
  idea: { tone: 'green', label: 'Suggestion' },
  problem: { tone: 'amber', label: 'Problem' },
  other: { tone: 'blue', label: 'Feedback' },
}
const replyUrl = (f: Feedback) =>
  `mailto:${encodeURIComponent(f.email ?? '')}?subject=${encodeURIComponent('Your note to Faithful Portion')}&body=${encodeURIComponent(`\n\nYou wrote:\n${f.message.slice(0, 1000)}`)}`

export function FeedbackPage() {
  const from = useLoad(api.feedback)
  const [show, setShow] = useState<'new' | 'done'>('new')
  const [kind, setKind] = useState<FeedbackKind | 'all'>('all')
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')

  async function mark(f: Feedback) {
    if (busy !== null) return
    setBusy(f.id)
    setError('')
    try {
      await api.setFeedback(f.id, !f.done)
      from.reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }
  const pill = (on: boolean) => clsx('h-10 px-4 rounded-full text-[14px] font-semibold', on ? 'bg-primary text-onfill' : 'bg-card text-white')
  return (
    <>
      <Heading title="Feedback" sub="Suggestions, problems and notes people send from the app." action={<Button size="md" variant="secondary" onClick={from.reload}>Refresh</Button>} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-4">
        <div className="flex gap-1.5" role="group" aria-label="New or done">
          {([['new', 'New'], ['done', 'Done']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={pill(show === k)}>
              {l}{from.data ? ` ${from.data.filter((f) => f.done === (k === 'done')).length}` : ''}
            </button>
          ))}
        </div>
        <span className="h-10 px-4 rounded-full bg-card inline-flex items-center focus-within:ring-2 focus-within:ring-ring/40">
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Kind" className="h-10 pr-1 bg-transparent text-white text-[14px] font-semibold border-0 outline-none cursor-pointer">
            <option value="all">All kinds</option>
            {FEEDBACK_KINDS.map((k) => <option key={k.value} value={k.value}>{KIND_TAG[k.value].label}</option>)}
          </select>
        </span>
      </div>
      {error && <div className="mb-4"><Problem>{error}</Problem></div>}
      <Loaded from={from}>
        {(all) => {
          const list = all.filter((f) => f.done === (show === 'done') && (kind === 'all' || f.kind === kind))
          if (!list.length) return <Empty>{show === 'new' ? 'Nothing new. Notes people send will show here.' : 'Nothing marked done yet.'}</Empty>
          return (
            <ul className="flex flex-col gap-2.5">
              {list.map((f) => {
                const tag = KIND_TAG[f.kind] ?? KIND_TAG.other
                return (
                  <li key={f.id}>
                    <Card className="p-4 md:p-5">
                      <div className="flex items-center gap-2.5">
                        <Tag tone={tag.tone}>{tag.label}</Tag>
                        <span className="text-secondary text-[13px]" title={format(parseISO(f.created_at), 'd MMM yyyy, HH:mm')}>{day(f.created_at)}, {ago(f.created_at)}</span>
                      </div>
                      <p className="text-white text-[16px] leading-relaxed mt-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{f.message}</p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3">
                        <p className="flex-1 min-w-[200px] text-secondary text-[13px] [overflow-wrap:anywhere]">{[f.name, f.email ?? 'Someone', f.from?.startsWith('phone') ? 'phone app' : null].filter(Boolean).join(', ')}</p>
                        <div className="flex gap-1.5">
                          {f.email && <a href={replyUrl(f)} className="h-10 px-3.5 rounded-full bg-surface text-white text-[13px] font-semibold inline-flex items-center gap-2"><Mail size={15} /> Reply</a>}
                          <Button size="sm" variant={f.done ? 'secondary' : 'primary'} className="h-10" disabled={busy === f.id} onClick={() => mark(f)}>{f.done ? 'Move back to new' : 'Mark as done'}</Button>
                        </div>
                      </div>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )
        }}
      </Loaded>
    </>
  )
}

/* ------------------------------------------------------------------ Activity */

const KINDS: Record<Happening['kind'], { icon: LucideIcon; say: string }> = {
  account: { icon: UserPlus, say: 'created an account' },
  waitlist: { icon: Clock, say: 'joined the wait list' },
  code: { icon: Ticket, say: 'made' },
  link: { icon: Link2, say: 'made the affiliate link' },
  feedback: { icon: MessageSquare, say: 'sent feedback' },
}
const dayName = (iso: string) => {
  const d = parseISO(iso)
  return isToday(d) ? 'Today' : isYesterday(d) ? 'Yesterday' : format(d, 'EEEE d MMMM')
}

export function ActivityPage() {
  const from = useLoad(api.activity)
  return (
    <>
      <Heading title="Activity" sub="The latest 150 things that happened." action={<Button size="md" variant="secondary" onClick={from.reload}>Refresh</Button>} />
      <Loaded from={from}>
        {(all) => {
          if (!all.length) return <Empty>Nothing has happened yet.</Empty>
          const groups = new Map<string, Happening[]>()
          for (const h of all) groups.set(dayName(h.at), [...(groups.get(dayName(h.at)) ?? []), h])
          return [...groups].map(([name, list]) => (
            <section key={name} className="mb-5">
              <h2 className="text-secondary text-[14px] font-semibold mb-2">{name}</h2>
              <Card>
                <ul className="divide-y divide-border">
                  {list.map((h, i) => {
                    const { icon: Icon, say } = KINDS[h.kind]
                    return (
                      <li key={i} className="px-4 md:px-5 py-3 flex items-start gap-3">
                        <span className="w-9 h-9 rounded-full bg-surface text-white flex items-center justify-center shrink-0"><Icon size={17} strokeWidth={1.8} /></span>
                        <div className="flex-1 min-w-0 pt-0.5">
                          <p className="text-white text-[15px] leading-snug [overflow-wrap:anywhere]">
                            <span className="font-semibold">{h.who ?? 'Someone'}</span> {say}
                            {h.kind === 'waitlist' ? (h.detail ? ` through ${h.detail}` : '') : h.kind === 'code' || h.kind === 'link' ? ` ${h.detail}` : ''}
                          </p>
                          {h.kind === 'feedback' && <p className="text-white text-[15px] leading-relaxed mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{h.detail}</p>}
                          <p className="text-secondary text-[13px]">{format(parseISO(h.at), 'HH:mm')}, {ago(h.at)}</p>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            </section>
          ))
        }}
      </Loaded>
    </>
  )
}
