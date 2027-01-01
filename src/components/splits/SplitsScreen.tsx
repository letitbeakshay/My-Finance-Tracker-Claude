import { useEffect, useMemo, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { format, parseISO } from 'date-fns'
import { Check, ChevronRight, Copy, Download, Eye, MessageCircle, Pencil, Plus, Search, Share2, Users, X } from 'lucide-react'
import { PageHeader, HeaderIconButton } from '../ui/PageHeader'
import { Btn, Card, DarkCard, H2, INK, KindDisc, MUTED, PALE, Seg } from '../insights/v2'
import { Avatar, BLUE_TINT, PageTitle, PickCircle, Pill, Tick, type PillTone } from './parts'
import { useAllCategories, useExpenses, useSplitEvents, useSplits } from '../../hooks/useLiveData'
import { formatCurrency, getCurrency } from '../../lib/currency'
import { PAYMENT_METHOD_LABELS, type Category, type Expense } from '../../types'
import {
  amountValue,
  computeShares,
  deleteSplit,
  cleanPhone,
  friendBalances,
  inSentence,
  methodLabel,
  newPersonId,
  newSplitKey,
  openPaidNote,
  pastPeople,
  personStatus,
  randomId,
  recordReceived,
  saveSplit,
  shareMessage,
  showPhone,
  splitLink,
  splitProblem,
  summarize,
  typedAmount,
  whatsappLink,
  type Split,
  type SplitEvent,
  type SplitMethod,
  type SplitPerson,
} from '../../lib/splits'
import { canSharePicture, drawSplitPicture, sharePicture, splitPictureText } from '../../lib/splitPicture'
import { PAID_METHOD_LABEL, peopleLine, waitingLabel } from '../../lib/splitLook'
import { fill, ink } from '../../lib/tones'

type Page =
  | { kind: 'home' }
  | { kind: 'edit'; id?: string; expenseId?: string }
  | { kind: 'detail'; id: string }
  | { kind: 'share'; id: string; person?: string }
  | { kind: 'confirm'; id: string; person: string }

const day = (iso: string) => format(parseISO(iso), 'd MMM')
const money = (n: number) => formatCurrency(n)

/** Splits with friends: the list, a new split, sharing it, and confirming what came back. */
export function SplitsScreen({ name, onBack, startExpenseId, startSplitId }: { name?: string; onBack: () => void; startExpenseId?: string; startSplitId?: string }) {
  const [page, setPage] = useState<Page>(startExpenseId ? { kind: 'edit', expenseId: startExpenseId } : startSplitId ? { kind: 'detail', id: startSplitId } : { kind: 'home' })
  const splits = useSplits()
  const eventsBy = useSplitEvents()
  const categories = useAllCategories()
  const byId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  const list = useMemo(() => (splits ?? []).filter((s): s is Split => !!s), [splits])
  const events = useMemo(() => eventsBy ?? new Map<string, SplitEvent[]>(), [eventsBy])
  const owner = (name?.trim() || 'Your friend').split(' ')[0]

  useEffect(() => {
    document.querySelector('.fp-page')?.scrollTo?.({ top: 0 })
  }, [page])

  const find = (id: string) => list.find((s) => s.id === id)
  const back = () => setPage({ kind: 'home' })
  const startedFromExpense = !!startExpenseId

  let body: ReactNode = null
  if (page.kind === 'home') body = <SplitsHome splits={list} events={events} byId={byId} onBack={onBack} onOpen={(id) => setPage({ kind: 'detail', id })} onNew={() => setPage({ kind: 'edit' })} onConfirm={(id, person) => setPage({ kind: 'confirm', id, person })} />
  if (page.kind === 'edit')
    body = (
      <SplitEditor
        split={page.id ? find(page.id) : undefined}
        expenseId={page.expenseId}
        past={pastPeople(list)}
        byId={byId}
        owner={owner}
        onBack={() => (page.id ? setPage({ kind: 'detail', id: page.id }) : startedFromExpense && page.expenseId ? onBack() : back())}
        onSaved={(s, isNew) => setPage(isNew ? { kind: 'share', id: s.id } : { kind: 'detail', id: s.id })}
        onDeleted={back}
      />
    )
  if (page.kind === 'detail') {
    const s = find(page.id)
    body = s ? (
      <SplitDetail split={s} events={events.get(s.id) ?? []} owner={owner} onBack={startSplitId === s.id ? onBack : back} onEdit={() => setPage({ kind: 'edit', id: s.id })} onShare={(person) => setPage({ kind: 'share', id: s.id, person })} onConfirm={(person) => setPage({ kind: 'confirm', id: s.id, person })} />
    ) : null
  }
  if (page.kind === 'share') {
    const s = find(page.id)
    body = s ? <SplitShare split={s} events={events.get(s.id) ?? []} owner={owner} first={page.person} onBack={() => setPage({ kind: 'detail', id: s.id })} /> : null
  }
  if (page.kind === 'confirm') {
    const s = find(page.id)
    body = s ? <SplitConfirm split={s} events={events.get(s.id) ?? []} personId={page.person} onBack={() => setPage({ kind: 'detail', id: s.id })} /> : null
  }
  return (
    <div className={clsx('px-5 pt-3 pb-12 w-full max-w-[560px] mx-auto', page.kind === 'home' || page.kind === 'detail' ? 'lg:max-w-[1080px] 2xl:max-w-[1240px]' : 'lg:max-w-[680px]')}>
      <div key={page.kind + ('id' in page ? page.id : '')} className="fp-step-in">
        {body ?? <PageHeader title="Splits with friends" onBack={back} />}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------

function SplitsHome({ splits, events, byId, onBack, onOpen, onNew, onConfirm }: { splits: Split[]; events: Map<string, SplitEvent[]>; byId: Map<string, Category>; onBack: () => void; onOpen: (id: string) => void; onNew: () => void; onConfirm: (id: string, person: string) => void }) {
  const friends = useMemo(() => friendBalances(splits, events).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)), [splits, events])
  const owed = friends.reduce((a, f) => a + Math.max(0, f.balance), 0)
  const owe = friends.reduce((a, f) => a + Math.max(0, -f.balance), 0)
  const claims = splits.flatMap((s) => summarize(s, events.get(s.id) ?? []).claims.map((c) => ({ split: s, ...c, share: summarize(s, events.get(s.id) ?? []).shares.get(c.person.id) ?? 0 })))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Splits with friends" onBack={onBack} right={<HeaderIconButton label="New split" onClick={onNew}><Plus size={20} strokeWidth={1.8} /></HeaderIconButton>} className="mb-3" />
      <div className={splits.length > 0 ? 'fp-cols gap-4!' : 'contents'}>
      <div className="fp-col gap-4!">
      <DarkCard gap={6}>
        <p className="text-[15px]" style={{ color: PALE }}>Friends owe you</p>
        <p className="text-[clamp(40px,13vw,52px)] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">{money(owed)}</p>
        <div className="flex items-center justify-between gap-3 mt-2 flex-wrap">
          <span className="text-[15px] font-semibold text-[#fff]">You owe {money(owe)}</span>
          <span className="text-[14px]" style={{ color: PALE }}>Net {money(Math.abs(owed - owe))} {owed - owe >= 0 ? 'to you' : 'from you'}</span>
        </div>
      </DarkCard>

      {splits.length === 0 && (
        <Card gap={10}>
          <h2 className={H2}>Share a bill with friends</h2>
          <p className="text-[15px] leading-[1.45]" style={{ color: MUTED }}>Add who was there and how to split it. Each friend gets a link to see their share, no sign-in needed. When they pay, you confirm it here.</p>
          <Btn size="lg" onClick={onNew} className="mt-1">Split a bill</Btn>
        </Card>
      )}

      {claims.length > 0 && (
        <section className="rounded-[22px] p-[18px] flex flex-col gap-3 shadow-[0_1px_3px_rgba(31,45,39,0.05)]" style={{ background: BLUE_TINT }}>
          <h2 className={H2}>Says they paid</h2>
          {claims.map((c) => (
            <div key={c.split.id + c.person.id} className="flex items-center gap-3">
              <Avatar name={c.person.name} />
              <span className="flex flex-col flex-1 min-w-0">
                <span className="text-[15px] font-semibold truncate" style={{ color: INK }}>{c.person.name} paid {money(c.share)}</span>
                <span className="text-[13px] truncate" style={{ color: MUTED }}>{c.split.title}, {day(c.split.date)}</span>
              </span>
              <Btn onClick={() => onConfirm(c.split.id, c.person.id)}>Confirm</Btn>
            </div>
          ))}
        </section>
      )}

      {friends.length > 0 && (
        <Card gap={4}>
          <h2 className={clsx(H2, 'mb-2')}>Friends</h2>
          {friends.map((f) => {
            const last = splits.find((s) => s.people.some((p) => !p.me && p.name.trim().toLowerCase() === f.name.trim().toLowerCase()))
            const sub =
              f.balance > 0
                ? f.claims > 0 ? `Owes you, ${f.claims} marked paid` : `Owes you for ${f.open} split${f.open === 1 ? '' : 's'}`
                : f.balance < 0 ? `You owe them, ${inSentence(f.lastTitle)}` : 'All settled'
            return (
              <button key={f.name} type="button" onClick={() => last && onOpen(last.id)} className="fp-row w-full flex items-center gap-3 min-h-[62px] text-left active:opacity-80">
                <Avatar name={f.name} />
                <span className="flex flex-col flex-1 min-w-0">
                  <span className="text-[15px] font-semibold truncate" style={{ color: INK }}>{f.name}</span>
                  <span className="text-[13px] truncate" style={{ color: MUTED }}>{sub}</span>
                </span>
                <span className="text-[15px] font-semibold tabular-nums" style={{ color: f.balance > 0 ? ink('#317352') : f.balance < 0 ? ink('#B9432F') : MUTED }}>{money(Math.abs(f.balance))}</span>
                <ChevronRight size={18} color={MUTED} />
              </button>
            )
          })}
        </Card>
      )}

      </div>
      {splits.length > 0 && (
        <section className="flex flex-col gap-1 mt-2 lg:mt-0 fp-wide-card">
          <h2 className={clsx(H2, 'mb-2')}>Recent splits</h2>
          {splits.map((s) => {
            const sum = summarize(s, events.get(s.id) ?? [])
            const me = s.people.find((p) => p.me)
            const iPaid = me?.id === s.paidBy
            let pill: [PillTone, string]
            if (sum.settled) pill = ['green', 'Settled']
            else if (!iPaid) pill = ['red', `You owe ${money(sum.youOwe)}`]
            else if (sum.done > 0) pill = ['amber', `${sum.done} of ${sum.owing} paid`]
            else pill = ['amber', 'Waiting']
            return (
              <button key={s.id} type="button" onClick={() => onOpen(s.id)} className="fp-row w-full flex items-center gap-3 min-h-[62px] text-left active:opacity-80">
                {s.categoryId && byId.get(s.categoryId) ? (
                  <KindDisc category={byId.get(s.categoryId)} byId={byId} />
                ) : (
                  <span className="w-[42px] h-[42px] rounded-full bg-[var(--f-e3efe8,#e3efe8)] text-accent-ink flex items-center justify-center shrink-0"><Users size={19} /></span>
                )}
                <span className="flex flex-col flex-1 min-w-0">
                  <span className="text-[15px] font-semibold truncate" style={{ color: INK }}>{s.place ? `${s.title}, ${s.place}` : s.title}</span>
                  <span className="text-[13px] truncate" style={{ color: MUTED }}>{day(s.date)}, {peopleLine(s.people, s.paidBy)}</span>
                </span>
                <span className="flex flex-col items-end gap-1 shrink-0">
                  <span className="text-[15px] font-semibold tabular-nums" style={{ color: INK }}>{money(s.total)}</span>
                  <Pill tone={pill[0]}>{pill[1]}</Pill>
                </span>
              </button>
            )
          })}
        </section>
      )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------

const ME: SplitPerson = { id: 'me', name: 'You', me: true }

function SplitEditor({ split, expenseId, past, byId, owner, onBack, onSaved, onDeleted }: { split?: Split; expenseId?: string; past: ReturnType<typeof pastPeople>; byId: Map<string, Category>; owner: string; onBack: () => void; onSaved: (s: Split, isNew: boolean) => void; onDeleted: () => void }) {
  const expenses = useExpenses()
  const expense: Expense | undefined = expenseId ? expenses?.find((e) => e.id === expenseId) : split?.expenseId ? expenses?.find((e) => e.id === split.expenseId) : undefined
  const category = expense ? byId.get(expense.categoryId) : split?.categoryId ? byId.get(split.categoryId) : undefined

  const [title, setTitle] = useState(split?.title ?? '')
  const [place, setPlace] = useState(split?.place ?? '')
  const [amount, setAmount] = useState(split ? String(split.total) : '')
  const [date, setDate] = useState(split?.date ?? format(new Date(), 'yyyy-MM-dd'))
  const [people, setPeople] = useState<SplitPerson[]>(split?.people ?? [ME])
  const [method, setMethod] = useState<SplitMethod>(split?.method ?? 'equal')
  // What is in each person's box as typed ("3." on the way to "3.45"); the number itself is on the person.
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [paidBy, setPaidBy] = useState(split?.paidBy ?? ME.id)
  const [left, setLeft] = useState<Set<string>>(new Set())
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  // From an expense: its amount, date and name, once it has loaded.
  const [filled, setFilled] = useState(false)
  if (expense && !split && !filled) {
    setFilled(true)
    setAmount(String(expense.amount))
    setDate(expense.date.slice(0, 10))
    setTitle(expense.notes?.trim() || category?.name || 'Bill')
  }

  const total = Number(amount) || 0
  const inSplit = people.filter((p) => !left.has(p.id))
  const shares = computeShares(total, method, inSplit)
  const shareOf = (id: string) => shares[inSplit.findIndex((p) => p.id === id)] ?? 0
  const iPaid = paidBy === ME.id
  const myShare = shareOf(ME.id)
  const theyOwe = Math.max(0, total - myShare)
  const payer = people.find((p) => p.id === paidBy)
  const head = split ? 'Edit split' : 'Split it'
  const sub = title && total ? `${title}, ${money(total)}` : undefined

  async function save() {
    const problem = !title.trim() ? 'Say what the bill was for.' : splitProblem(total, method, inSplit)
    if (problem) return setError(problem)
    setBusy(true)
    setError('')
    const next: Split = {
      id: split?.id ?? crypto.randomUUID(),
      token: split?.token ?? randomId(12),
      key: split?.key ?? newSplitKey(),
      title: title.trim(),
      place: place.trim() || undefined,
      date,
      total,
      paidBy: inSplit.some((p) => p.id === paidBy) ? paidBy : ME.id,
      method,
      people: inSplit,
      expenseId: split?.expenseId ?? expense?.id,
      categoryId: split?.categoryId ?? expense?.categoryId,
      createdAt: split?.createdAt ?? new Date().toISOString(),
      sharedAt: split?.sharedAt,
    }
    try {
      await saveSplit(next, owner, getCurrency().code)
      onSaved(next, !split)
    } catch (e) {
      setError((e as { message?: string }).message ?? 'Could not save. Please try again.')
      setBusy(false)
    }
  }

  if (adding)
    return (
      <AddPeople
        past={past}
        current={people}
        onBack={() => setAdding(false)}
        onDone={(picked) => {
          setPeople([...people, ...picked])
          setAdding(false)
        }}
      />
    )

  const field = 'h-12 w-full rounded-[14px] bg-bg px-3.5 text-[15px] outline-none focus:ring-2 focus:ring-[#317352]/40'
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={<PageTitle title={head} sub={sub} />} onBack={onBack} className="mb-3" />

      {expense ? (
        <Card className="flex-row! items-center gap-3!">
          <KindDisc category={category} byId={byId} />
          <span className="flex flex-col flex-1 min-w-0">
            <span className="text-[16px] font-semibold truncate" style={{ color: INK }}>{place || title}</span>
            <span className="text-[13px] truncate" style={{ color: MUTED }}>{day(date)}, you paid with {PAYMENT_METHOD_LABELS[expense.paymentMethod] ?? 'cash'}</span>
          </span>
          <span className="text-[22px] font-semibold tabular-nums tracking-[-0.02em]" style={{ color: INK }}>{money(total)}</span>
        </Card>
      ) : (
        <Card gap={10}>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium" style={{ color: MUTED }}>
            What was it for?
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Dinner" maxLength={60} className={field} style={{ color: INK }} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium" style={{ color: MUTED }}>
            Where (optional)
            <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Barbeque Nation" maxLength={60} className={field} style={{ color: INK }} />
          </label>
          <div className="grid grid-cols-2 gap-2.5 [&>*]:min-w-0 [&_input]:min-w-0">
            <label className="flex flex-col gap-1.5 text-[13px] font-medium" style={{ color: MUTED }}>
              Amount
              <input value={amount} onChange={(e) => setAmount(typedAmount(e.target.value))} inputMode="decimal" placeholder="0" className={clsx(field, 'tabular-nums')} style={{ color: INK }} />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-medium" style={{ color: MUTED }}>
              Date
              <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className={field} style={{ color: INK }} />
            </label>
          </div>
        </Card>
      )}

      <div className="flex items-center justify-between mt-2">
        <h2 className={H2}>Who was there?</h2>
        <button type="button" onClick={() => setAdding(true)} className="h-11 px-2 flex items-center gap-1.5 text-[15px] font-semibold" style={{ color: INK }}>
          <Plus size={17} strokeWidth={2} /> Add people
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {people.map((p) => (
          <span key={p.id} className="flex items-center gap-2 h-11 pl-1 pr-2 rounded-[22px] bg-card">
            <Avatar name={p.name} me={p.me} size={34} />
            <span className="text-[15px] font-semibold pr-1" style={{ color: INK }}>{p.name}</span>
            {!p.me && (
              <button type="button" aria-label={`Remove ${p.name}`} onClick={() => { setPeople(people.filter((x) => x.id !== p.id)); if (paidBy === p.id) setPaidBy(ME.id) }} className="w-7 h-7 -mr-1 flex items-center justify-center" style={{ color: MUTED }}>
                <X size={15} />
              </button>
            )}
          </span>
        ))}
      </div>

      {people.length > 1 && (
        <>
          <h2 className={clsx(H2, 'mt-2')}>Who paid?</h2>
          <div className="flex flex-wrap gap-2">
            {people.map((p) => (
              <button key={p.id} type="button" onClick={() => setPaidBy(p.id)} aria-pressed={paidBy === p.id} className={clsx('h-10 px-4 rounded-[20px] text-[14px] font-semibold', paidBy === p.id ? 'text-[#fff]' : '')} style={paidBy === p.id ? { background: fill('#317352') } : { background: fill('#fff'), color: INK }}>
                {p.me ? 'You' : p.name}
              </button>
            ))}
          </div>
        </>
      )}

      <h2 className={clsx(H2, 'mt-2')}>How to split</h2>
      <Seg value={method} label="How to split" onChange={(m) => { setMethod(m); setTyped({}); setPeople(people.map((p) => ({ ...p, value: undefined }))) }} options={(['equal', 'exact', 'percent', 'shares'] as const).map((m) => [m, methodLabel[m]] as const)} />

      <Card gap={4}>
        {people.map((p) => {
          const on = !left.has(p.id)
          const subLine = p.me ? 'Your share' : p.id === paidBy ? 'Paid the bill' : p.phone ? 'From contacts' : 'Added by you'
          return (
            <div key={p.id} className="flex items-center gap-3 min-h-[60px]">
              <Avatar name={p.name} me={p.me} />
              <span className="flex flex-col flex-1 min-w-0">
                <span className="text-[15px] font-semibold truncate" style={{ color: INK }}>{p.name}</span>
                <span className="text-[13px] truncate" style={{ color: MUTED }}>{subLine}</span>
              </span>
              {method === 'equal' ? (
                <>
                  <span className="text-[15px] font-semibold tabular-nums" style={{ color: on ? INK : MUTED }}>{money(on ? shareOf(p.id) : 0)}</span>
                  <Tick
                    on={on}
                    label={`${p.name} is in this split`}
                    onClick={() => {
                      const next = new Set(left)
                      if (on) next.add(p.id)
                      else next.delete(p.id)
                      setLeft(next)
                    }}
                  />
                </>
              ) : (
                <span className="flex items-center gap-2">
                  {method !== 'exact' && <span className="text-[13px] tabular-nums" style={{ color: MUTED }}>{money(shareOf(p.id))}</span>}
                  <input
                    aria-label={`${p.name}: ${method === 'exact' ? 'amount' : method === 'percent' ? 'percent' : 'shares'}`}
                    inputMode="decimal"
                    value={typed[p.id] ?? p.value ?? ''}
                    placeholder={method === 'shares' ? '1' : '0'}
                    onChange={(e) => {
                      const v = typedAmount(e.target.value)
                      setTyped({ ...typed, [p.id]: v })
                      setPeople(people.map((x) => (x.id === p.id ? { ...x, value: amountValue(v) } : x)))
                    }}
                    className="w-[104px] h-10 rounded-[12px] bg-bg px-3 text-right text-[15px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-[#317352]/40"
                    style={{ color: INK }}
                  />
                  {method !== 'exact' && <span className="w-4 text-[13px]" style={{ color: MUTED }}>{method === 'percent' ? '%' : '×'}</span>}
                </span>
              )}
            </div>
          )
        })}
      </Card>

      {people.length > 1 && total > 0 && (
        <DarkCard gap={6}>
          <div className="flex items-center justify-between gap-3 relative">
            <span className="text-[15px]" style={{ color: PALE }}>{iPaid ? 'They owe you' : `You owe ${payer?.name ?? 'them'}`}</span>
            <span className="text-[28px] font-semibold tracking-[-0.03em] text-[#fff] tabular-nums">{money(iPaid ? theyOwe : myShare)}</span>
          </div>
          <p className="text-[14px] relative" style={{ color: PALE }}>{iPaid ? `Your own share is ${money(myShare)}` : `${payer?.name ?? 'They'} paid ${money(total)}`}</p>
        </DarkCard>
      )}

      {error && <p role="alert" className="text-[14px] text-danger">{error}</p>}
      <Btn size="lg" onClick={save} disabled={busy}>{split ? 'Save' : 'Save and share'}</Btn>

      {split && (
        confirmDelete ? (
          <div className="flex gap-2">
            <Btn tone="white" size="lg" className="flex-1" onClick={() => setConfirmDelete(false)}>Keep it</Btn>
            <Btn tone="white" size="lg" className="flex-1 text-danger!" onClick={async () => { await deleteSplit(split.id); onDeleted() }}>Delete split</Btn>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="h-11 text-[15px] font-semibold text-danger">Delete this split</button>
        )
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------

interface ContactPickerNavigator {
  contacts?: { select: (props: string[], opts: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> }
}

function AddPeople({ past, current, onBack, onDone }: { past: ReturnType<typeof pastPeople>; current: SplitPerson[]; onBack: () => void; onDone: (people: SplitPerson[]) => void }) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<Map<string, SplitPerson>>(new Map())
  const [fromPhone, setFromPhone] = useState<SplitPerson[]>([])
  const taken = new Set(current.map((p) => p.name.trim().toLowerCase()))
  const key = (p: SplitPerson) => p.name.trim().toLowerCase()
  const match = (p: SplitPerson) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || (p.phone ?? '').includes(q.replace(/\D/g, '') || '¬')
  const before = past.filter((x) => !taken.has(key(x.person)) && match(x.person))
  const contacts = fromPhone.filter((p) => !taken.has(key(p)) && match(p))
  const typed = q.trim()
  const known = new Set([...past.map((x) => key(x.person)), ...fromPhone.map(key), ...taken])
  const canAddTyped = typed.length > 0 && !/^\+?[\d\s-]+$/.test(typed) && !known.has(typed.toLowerCase())
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as ContactPickerNavigator
  const toggle = (p: SplitPerson) => {
    const next = new Map(picked)
    if (next.has(key(p))) next.delete(key(p))
    else next.set(key(p), { id: newPersonId(), name: p.name.trim(), phone: p.phone })
    setPicked(next)
  }

  async function chooseContacts() {
    try {
      const got = await nav.contacts!.select(['name', 'tel'], { multiple: true })
      const people = got
        .map((c) => ({ id: newPersonId(), name: (c.name?.[0] ?? '').trim(), phone: cleanPhone(c.tel?.[0], getCurrency().code) }))
        .filter((p) => p.name)
      setFromPhone([...fromPhone, ...people])
      const next = new Map(picked)
      for (const p of people) next.set(key(p), p)
      setPicked(next)
    } catch {
      // Closed without choosing.
    }
  }

  const row = (p: SplitPerson, sub: string, badge?: boolean) => (
    <button key={key(p)} type="button" onClick={() => toggle(p)} aria-pressed={picked.has(key(p))} className="w-full flex items-center gap-3 min-h-[60px] text-left">
      <Avatar name={p.name} />
      <span className="flex flex-col flex-1 min-w-0">
        <span className="flex items-center gap-2 min-w-0">
          <span className="text-[15px] font-semibold truncate" style={{ color: INK }}>{p.name}</span>
          {badge && <Pill tone="green">Split before</Pill>}
        </span>
        <span className="text-[13px] truncate" style={{ color: MUTED }}>{sub}</span>
      </span>
      <PickCircle on={picked.has(key(p))} />
    </button>
  )

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={<PageTitle title="Add people" sub={`${picked.size} picked`} />} onBack={onBack} className="mb-3" />
      <label className="flex items-center gap-3 h-[50px] rounded-[25px] bg-card px-4">
        <Search size={19} color={MUTED} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search or type a name" className="flex-1 bg-transparent outline-none text-[16px]" style={{ color: INK }} autoFocus />
      </label>

      {canAddTyped && (
        <Card className="py-2!">
          <button type="button" onClick={() => { toggle({ id: '', name: typed }); setQ('') }} className="w-full flex items-center gap-3 min-h-[56px] text-left">
            <span className="w-[42px] h-[42px] rounded-full bg-[var(--f-e3efe8,#e3efe8)] text-accent-ink flex items-center justify-center"><Plus size={19} /></span>
            <span className="text-[15px] font-semibold" style={{ color: INK }}>Add “{typed}”</span>
          </button>
        </Card>
      )}

      {[...picked.values()].filter((p) => !past.some((x) => key(x.person) === key(p)) && !fromPhone.some((c) => key(c) === key(p))).length > 0 && (
        <>
          <p className="text-[14px] font-medium" style={{ color: MUTED }}>New</p>
          <Card gap={0} className="py-1!">
            {[...picked.values()].filter((p) => !past.some((x) => key(x.person) === key(p)) && !fromPhone.some((c) => key(c) === key(p))).map((p) => row(p, 'Added by you'))}
          </Card>
        </>
      )}

      {before.length > 0 && (
        <>
          <p className="text-[14px] font-medium" style={{ color: MUTED }}>Split with you before</p>
          <Card gap={0} className="py-1!">{before.map((x) => row(x.person, `${x.count} split${x.count === 1 ? '' : 's'} together`))}</Card>
        </>
      )}

      <p className="text-[14px] font-medium" style={{ color: MUTED }}>From your contacts</p>
      {contacts.length > 0 && <Card gap={0} className="py-1!">{contacts.map((p) => row(p, showPhone(p.phone)))}</Card>}
      {nav.contacts?.select && (
        <Btn tone="white" size="lg" onClick={chooseContacts}><Users size={18} /> Choose from contacts</Btn>
      )}
      <ContactForm
        taken={known}
        onAdd={(p) => {
          setFromPhone([...fromPhone, p])
          setPicked(new Map(picked).set(key(p), p))
        }}
      />

      <p className="text-[13px] leading-[1.45]" style={{ color: MUTED }}>People who are not on Faithful Portion still get a link. They can see the split without signing in.</p>
      <Btn size="lg" disabled={picked.size === 0} onClick={() => onDone([...picked.values()])}>
        {picked.size === 0 ? 'Add people' : `Add ${picked.size} ${picked.size === 1 ? 'person' : 'people'}`}
      </Btn>
    </div>
  )
}

/**
 * Add someone from your contacts. Websites cannot read your contacts, but iPhone (and Android) can fill these two
 * boxes from a contact you pick: tap Name, then AutoFill › Contact (or the contact suggestion above the keyboard).
 */
function ContactForm({ taken, onAdd }: { taken: Set<string>; onAdd: (p: SplitPerson) => void }) {
  const [name, setName] = useState('')
  const [tel, setTel] = useState('')
  const [error, setError] = useState('')
  const field = 'h-12 w-full min-w-0 rounded-[14px] bg-bg px-3.5 text-[16px] outline-none focus:ring-2 focus:ring-[#317352]/40'
  function add() {
    const n = name.trim()
    if (!n) return setError('Enter a name, or pick a contact.')
    if (taken.has(n.toLowerCase())) return setError(`${n} is already in the list.`)
    const phone = cleanPhone(tel, getCurrency().code)
    if (tel.trim() && !phone) return setError('That phone number does not look right.')
    onAdd({ id: newPersonId(), name: n, phone })
    setName('')
    setTel('')
    setError('')
  }
  return (
    <form
      className="rounded-[22px] bg-card p-[18px] flex flex-col gap-2.5 shadow-[0_1px_3px_rgba(31,45,39,0.05)]"
      onSubmit={(e) => {
        e.preventDefault()
        add()
      }}
    >
      <p className="text-[13px] leading-[1.45]" style={{ color: MUTED }}>Tap Name and choose <span className="font-semibold" style={{ color: INK }}>AutoFill › Contact</span> to fill it from your contacts, or type it in.</p>
      <input name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name" maxLength={60} className={field} style={{ color: INK }} />
      <input name="tel" type="tel" autoComplete="tel" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="Phone, for WhatsApp (optional)" aria-label="Phone number" maxLength={24} className={field} style={{ color: INK }} />
      {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
      <button type="submit" className="h-11 rounded-[22px] bg-[var(--f-edf3ef,#edf3ef)] text-[14px] font-semibold flex items-center justify-center gap-1.5" style={{ color: INK }}>
        <Plus size={16} strokeWidth={2} /> Add this person
      </button>
    </form>
  )
}

// ---------------------------------------------------------------------------------------------------------------

function SplitShare({ split, events, owner, first, onBack }: { split: Split; events: SplitEvent[]; owner: string; first?: string; onBack: () => void }) {
  const others = split.people.filter((p) => !p.me && p.id !== split.paidBy)
  const sum = summarize(split, [])
  const [to, setTo] = useState(first ?? others[0]?.id)
  const person = others.find((p) => p.id === to) ?? others[0]
  const link = person ? splitLink(split, person.id) : ''
  const initial = person ? shareMessage(split, sum.shares.get(person.id) ?? 0, money, link) : ''
  const [edited, setEdited] = useState<Record<string, string>>({})
  const message = person ? (edited[person.id] ?? initial) : ''
  const [copied, setCopied] = useState(false)

  // The picture is drawn ahead of time: browsers only open the share list straight after a tap.
  const words = splitPictureText(split, events, money)
  const wordsKey = JSON.stringify(words)
  const [picture, setPicture] = useState<{ file: File; url: string } | null>(null)
  const [shareError, setShareError] = useState('')
  useEffect(() => {
    let url = ''
    let live = true
    drawSplitPicture(JSON.parse(wordsKey), `${import.meta.env.BASE_URL}icon-192.png`)
      .then((file) => {
        if (!live) return
        url = URL.createObjectURL(file)
        setPicture({ file, url })
      })
      .catch((e) => console.warn('Could not draw the picture', e))
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [wordsKey])
  const withPicture = canSharePicture(picture?.file ?? null)

  async function sendWithPicture() {
    if (!picture) return
    setShareError('')
    try {
      if (await sharePicture(picture.file, message)) void markShared()
    } catch {
      setShareError('Could not open the share list. Send the message on its own instead.')
    }
  }

  async function markShared() {
    if (!person || split.sharedAt?.[person.id]) return
    const next = { ...split, sharedAt: { ...split.sharedAt, [person.id]: new Date().toISOString() } }
    try {
      await saveSplit(next, owner, getCurrency().code)
    } catch {
      // Sharing still works; only the "shared" note is missing.
    }
  }

  const copyButton = (
    <Btn tone="white" size="lg" onClick={async () => { await navigator.clipboard?.writeText(link); setCopied(true); void markShared(); setTimeout(() => setCopied(false), 1800) }}>
      {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? 'Copied' : 'Copy link'}
    </Btn>
  )

  if (!person)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Share the split" onBack={onBack} className="mb-3" />
        <Card><p className="text-[15px]" style={{ color: MUTED }}>{split.paidBy === 'me' ? 'Add someone to this split to share it.' : 'Someone else paid this bill, so there is nobody to send it to.'}</p></Card>
      </div>
    )

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={<PageTitle title="Share the split" sub={`${split.title}, ${money(split.total)}`} />} onBack={onBack} className="mb-3" />
      <p className="text-[14px] font-medium" style={{ color: MUTED }}>Send to</p>
      <div className="flex flex-wrap gap-2 -mt-1">
        {others.map((p) => (
          <button key={p.id} type="button" onClick={() => setTo(p.id)} aria-pressed={p.id === person.id} className="flex items-center gap-2 h-11 pl-1 pr-3.5 rounded-[22px] bg-card" style={p.id === person.id ? { boxShadow: 'inset 0 0 0 2px #317352' } : undefined}>
            <Avatar name={p.name} size={34} />
            <span className="text-[15px] font-semibold" style={{ color: INK }}>{p.name}</span>
            {split.sharedAt?.[p.id] && <Check size={15} color={ink('#317352')} />}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between mt-1">
        <p className="text-[14px] font-semibold" style={{ color: INK }}>Message</p>
        <p className="text-[13px]" style={{ color: MUTED }}>You can edit it</p>
      </div>
      <textarea
        value={message}
        onChange={(e) => setEdited({ ...edited, [person.id]: e.target.value })}
        rows={12}
        aria-label="Message"
        className="w-full rounded-[22px] bg-card p-[18px] text-[15px] leading-[1.5] outline-none focus:ring-2 focus:ring-[#317352]/40 resize-none"
        style={{ color: INK }}
      />
      <Card className="flex-row! items-center gap-3!">
        <span className="w-[42px] h-[42px] rounded-full bg-[var(--f-e3efe8,#e3efe8)] text-accent-ink flex items-center justify-center shrink-0"><Eye size={19} /></span>
        <span className="flex flex-col min-w-0">
          <span className="text-[15px] font-semibold" style={{ color: INK }}>What {person.name} will see</span>
          <span className="text-[13px] leading-[1.4]" style={{ color: MUTED }}>Their share, who was there and the bill total. Not your other money.</span>
        </span>
      </Card>
      {picture && (
        <>
          <p className="text-[14px] font-semibold mt-1" style={{ color: INK }}>Picture</p>
          <img src={picture.url} alt={`${words.title}, total ${words.total}. ${words.owing}${words.settled ? '' : `, ${words.amount}`}.`} className="w-full max-w-[300px] self-center rounded-[22px]" />
        </>
      )}
      {withPicture ? (
        <>
          <Btn size="lg" onClick={() => void sendWithPicture()}><Share2 size={18} /> Send with the picture</Btn>
          <p className="text-[13px] leading-[1.45] text-center -mt-1" style={{ color: MUTED }}>Choose WhatsApp, then {person.name}. If the words do not come along, paste them: they are already copied.</p>
          <div className="grid grid-cols-2 gap-2.5">
            <WhatsAppLink message={message} phone={person.phone} onOpen={() => void markShared()} white>Message only</WhatsAppLink>
            {copyButton}
          </div>
        </>
      ) : (
        <>
          <WhatsAppLink message={message} phone={person.phone} onOpen={() => void markShared()}>Send on WhatsApp</WhatsAppLink>
          <div className={clsx('grid gap-2.5', picture && 'grid-cols-2')}>
            {copyButton}
            {picture && (
              <a href={picture.url} download="split.png" className="flex items-center justify-center gap-2 h-[50px] rounded-[25px] bg-card text-[16px] font-semibold" style={{ color: INK }}>
                <Download size={18} /> Save picture
              </a>
            )}
          </div>
        </>
      )}
      {shareError && <p role="alert" className="text-[14px] text-danger">{shareError}</p>}
    </div>
  )
}

/** Opens WhatsApp with the message filled in, straight to the friend when their number is known. */
function WhatsAppLink({ message, phone, onOpen, white, children }: { message: string; phone?: string; onOpen: () => void; white?: boolean; children: ReactNode }) {
  return (
    <a
      href={whatsappLink(message, phone)}
      target="_blank"
      rel="noreferrer"
      onClick={onOpen}
      className="flex items-center justify-center gap-2 h-[50px] rounded-[25px] text-[16px] font-semibold"
      style={white ? { background: fill('#fff'), color: INK } : { background: fill('#317352'), color: '#fff' }}
    >
      <MessageCircle size={19} /> {children}
    </a>
  )
}

// ---------------------------------------------------------------------------------------------------------------

function SplitDetail({ split, events, owner, onBack, onEdit, onShare, onConfirm }: { split: Split; events: SplitEvent[]; owner: string; onBack: () => void; onEdit: () => void; onShare: (person?: string) => void; onConfirm: (person: string) => void }) {
  const sum = summarize(split, events)
  const me = split.people.find((p) => p.me)
  const iPaid = me?.id === split.paidBy
  const payer = split.people.find((p) => p.id === split.paidBy)
  const [busy, setBusy] = useState(false)
  void owner

  const rank = { received: 0, says_paid: 1, waiting: 2, yours: 3, paid_bill: 4 } as const
  const pieces = split.people
    .filter((p) => p.id !== split.paidBy && (iPaid || p.me))
    .map((p) => personStatus(split, p, events).kind)
    .sort((a, b) => rank[a] - rank[b])
  const rows = [...split.people].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0) || rank[personStatus(split, a, events).kind] - rank[personStatus(split, b, events).kind])

  async function receive(ids: string[]) {
    setBusy(true)
    try {
      for (const id of ids) await recordReceived(split.id, id)
    } finally {
      setBusy(false)
    }
  }

  const pending = split.people.filter((p) => !p.me && p.id !== split.paidBy && personStatus(split, p, events).kind !== 'received').map((p) => p.id)
  const nameOf = (id: string) => split.people.find((p) => p.id === id)?.name ?? 'Someone'
  const activity: { text: string; at: string }[] = []
  for (const e of events) {
    if (e.kind === 'opened') activity.push({ text: `${nameOf(e.person)} opened the link`, at: e.createdAt })
    if (e.kind === 'paid' && !events.some((x) => x.person === e.person && x.kind === 'received' && x.id > e.id)) activity.push({ text: `${nameOf(e.person)} marked it as paid`, at: e.createdAt })
    if (e.kind === 'received') activity.push({ text: e.person === me?.id ? `You paid ${payer?.name ?? 'them'}` : `${nameOf(e.person)} paid, you marked received`, at: e.createdAt })
    if (e.kind === 'not_received') activity.push({ text: `You said ${nameOf(e.person)}'s money has not come yet`, at: e.createdAt })
  }
  const shared = Object.values(split.sharedAt ?? {}).sort()
  if (shared.length) activity.push({ text: `You shared with ${shared.length} ${shared.length === 1 ? 'person' : 'people'}`, at: shared[0] })
  activity.sort((a, b) => b.at.localeCompare(a.at))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={<PageTitle title={split.title} sub={day(split.date)} />} onBack={onBack} right={<HeaderIconButton label="Edit split" onClick={onEdit}><Pencil size={18} strokeWidth={1.8} /></HeaderIconButton>} className="mb-3" />
      <div className="fp-cols gap-4!">
      <div className="fp-col gap-4!">
      <DarkCard gap={6}>
        <div className="flex items-center justify-between gap-3 text-[14px]" style={{ color: PALE }}>
          <span className="truncate">{split.place ?? split.title}</span>
          <span className="whitespace-nowrap">{iPaid ? `You paid ${money(split.total)}` : `${payer?.name} paid ${money(split.total)}`}</span>
        </div>
        <p className="text-[clamp(40px,13vw,52px)] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">{money(iPaid ? sum.toCome : sum.youOwe)}</p>
        <p className="text-[15px] font-semibold text-[#fff]">
          {iPaid ? `still to come back, of ${money(sum.othersOwe)}` : sum.youOwe > 0 ? `you owe ${payer?.name}` : 'all paid'}
        </p>
        {pieces.length > 0 && (
          <div className="flex gap-1 mt-2" role="img" aria-label={`${sum.done} of ${sum.owing} paid`}>
            {pieces.map((k, i) => (
              <span key={i} className="flex-1 h-2.5 rounded-[5px]" style={{ background: k === 'received' ? fill('#fff') : k === 'says_paid' ? '#A9C4F5' : 'rgba(255,255,255,0.2)' }} />
            ))}
          </div>
        )}
      </DarkCard>

      <Card gap={4}>
        <h2 className={clsx(H2, 'mb-2')}>Who owes what</h2>
        {rows.map((p) => {
          const st = personStatus(split, p, events)
          const share = sum.shares.get(p.id) ?? 0
          let pill: [PillTone, string]
          if (st.kind === 'paid_bill') pill = ['grey', p.me ? 'Your share' : 'Paid the bill']
          else if (st.kind === 'yours') pill = ['grey', 'Your share']
          else if (st.kind === 'received') pill = ['green', p.me ? `Paid ${day(st.at)}` : `Received ${day(st.at)}`]
          else if (st.kind === 'says_paid') pill = ['blue', 'Says they paid you']
          else pill = ['amber', waitingLabel(st.since)]
          return (
            <div key={p.id} className="flex items-center gap-3 min-h-[68px] lg:py-2">
              <Avatar name={p.name} me={p.me} />
              <span className="flex flex-col items-start gap-1 flex-1 min-w-0">
                <span className="text-[15px] font-semibold truncate max-w-full" style={{ color: INK }}>{p.me ? 'You' : p.name}</span>
                <Pill tone={pill[0]}>{pill[1]}</Pill>
              </span>
              <span className="flex flex-col items-end gap-1.5">
                <span className="text-[15px] font-semibold tabular-nums" style={{ color: INK }}>{money(share)}</span>
                {iPaid && st.kind === 'says_paid' && <Btn onClick={() => onConfirm(p.id)}>Yes, received</Btn>}
                {iPaid && st.kind === 'waiting' && <Btn tone="pale" onClick={() => onShare(p.id)}>{st.since ? 'Remind' : 'Share'}</Btn>}
                {!iPaid && p.me && st.kind === 'yours' && <Btn disabled={busy} onClick={() => receive([p.id])}>I paid it</Btn>}
              </span>
            </div>
          )
        })}
      </Card>

      </div>
      <div className="fp-col gap-4!">
      {activity.length > 0 && (
        <Card gap={0}>
          <h2 className={clsx(H2, 'mb-2')}>Activity</h2>
          {activity.map((a, i) => (
            <div key={i} className="flex items-center justify-between gap-3 min-h-[42px]">
              <span className="text-[15px]" style={{ color: INK }}>{a.text}</span>
              <span className="text-[13px] whitespace-nowrap" style={{ color: MUTED }}>{day(a.at)}</span>
            </div>
          ))}
        </Card>
      )}

      {iPaid && (
        <div className="grid grid-cols-2 gap-2.5">
          <Btn tone="pale" size="lg" onClick={() => onShare()}><Share2 size={18} /> Share again</Btn>
          <Btn tone="white" size="lg" disabled={busy || pending.length === 0} onClick={() => receive(pending)}>All received</Btn>
        </div>
      )}
      </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------

function SplitConfirm({ split, events, personId, onBack }: { split: Split; events: SplitEvent[]; personId: string; onBack: () => void }) {
  const person = split.people.find((p) => p.id === personId)
  const st = person ? personStatus(split, person, events) : null
  const share = summarize(split, events).shares.get(personId) ?? 0
  const note = st?.kind === 'says_paid' ? openPaidNote(split, st.event) : null
  const [busy, setBusy] = useState(false)
  if (!person) return null

  async function answer(kind: 'received' | 'not_received') {
    setBusy(true)
    try {
      await recordReceived(split.id, personId, kind)
      onBack()
    } catch {
      setBusy(false)
    }
  }

  const when = st?.kind === 'says_paid' ? format(parseISO(st.at), "d MMM, h:mm a").replace('AM', 'am').replace('PM', 'pm') : null
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={<PageTitle title={`${person.name} paid?`} sub={`${split.title}, ${day(split.date)}`} />} onBack={onBack} className="mb-3" />
      <div className="flex flex-col items-center gap-2 text-center mt-2">
        <Avatar name={person.name} size={80} />
        <h2 className="text-[21px] font-semibold tracking-[-0.015em] mt-3" style={{ color: INK }}>{st?.kind === 'received' ? `You received it from ${person.name}` : `${person.name} says they paid you`}</h2>
        <p className="text-[44px] font-semibold tracking-[-0.04em] tabular-nums" style={{ color: INK }}>{money(share)}</p>
        {when && <p className="text-[14px]" style={{ color: MUTED }}>Marked {when}{note ? `, by ${PAID_METHOD_LABEL[note.method]}` : ''}</p>}
      </div>
      <Card gap={10}>
        {note?.note && (
          <div className="flex justify-between gap-4 text-[14px]">
            <span style={{ color: MUTED }}>Their note</span>
            <span className="text-right font-medium" style={{ color: INK }}>“{note.note}”</span>
          </div>
        )}
        <div className="flex justify-between gap-4 text-[14px]">
          <span style={{ color: MUTED }}>Where it goes</span>
          <span className="text-right font-medium" style={{ color: INK }}>Closes their share of this split</span>
        </div>
      </Card>
      <p className="text-[14px] text-center leading-[1.45] px-2" style={{ color: MUTED }}>Check your bank or UPI app first. Once you confirm, {person.name} sees it as received.</p>
      <Btn size="lg" disabled={busy || st?.kind === 'received'} onClick={() => answer('received')}><Check size={18} /> Yes, I received it</Btn>
      {st?.kind === 'says_paid' && <Btn tone="white" size="lg" disabled={busy} onClick={() => answer('not_received')}>Not received yet</Btn>}
    </div>
  )
}
