/**
 * Splits with friends on the phone (canvas: New: Split with friends). The same screens as the web app's
 * src/components/splits/SplitsScreen.tsx, over the same shared code (src/lib/splits.ts).
 * The page your friends open from the link is on the web (they need no app).
 */
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Image, Linking, Platform, Pressable, Share, TextInput, View } from 'react-native'
import { Asset } from 'expo-asset'
import * as Sharing from 'expo-sharing'
import { captureRef } from 'react-native-view-shot'
import { useLocalSearchParams } from 'expo-router'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, Check, ChevronRight, Copy, Download, Eye, MessageCircle, Pencil, Plus, Search, Share2, Users, X } from 'lucide-react-native'
import { useAllCategories, useExpenses, useSplitEvents, useSplits } from '@shared/hooks/useLiveData'
import { formatCurrency, getCurrency } from '@shared/lib/currency'
import { PAYMENT_METHOD_LABELS, type Category, type Expense } from '@shared/types'
import {
  amountValue,
  cleanPhone,
  computeShares,
  deleteSplit,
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
} from '@shared/lib/splits'
import { PICTURE_FOOTER, canSharePicture, drawSplitPicture, sharePicture, splitPictureText, type SplitPictureText } from '@shared/lib/splitPicture'
import { PAID_METHOD_LABEL, avatarColors, peopleLine, waitingLabel } from '@shared/lib/splitLook'
import { IconChip, NO_OUTLINE, Screen, Txt } from '@/components/ui'
import { goBack, confirm, errorText } from '@/components/kit'
import { V2, Field } from '@/components/addkit'
import { ACard, Btn, DarkCard, H2, KindDisc, PALE, Seg } from '@/components/analytics'
import { useAuth } from '@/lib/auth'
import { FONT } from '@/theme'
import { fill, ink, tones } from '@shared/lib/tones'

type Page =
  | { kind: 'home' }
  | { kind: 'edit'; id?: string; expenseId?: string }
  | { kind: 'detail'; id: string }
  | { kind: 'share'; id: string; person?: string }
  | { kind: 'confirm'; id: string; person: string }

const num = { fontVariant: ['tabular-nums' as const] }
const day = (iso: string) => format(parseISO(iso), 'd MMM')
const money = (n: number) => formatCurrency(n)
const LOGO = require('../../assets/images/icon.png') as number

export default function SplitsRoute() {
  const p = useLocalSearchParams<{ expense?: string; split?: string }>()
  const { name } = useAuth()
  const [page, setPage] = useState<Page>(p.expense ? { kind: 'edit', expenseId: p.expense } : p.split ? { kind: 'detail', id: p.split } : { kind: 'home' })
  const splits = useSplits()
  const eventsBy = useSplitEvents()
  const categories = useAllCategories()
  const byId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  const list = useMemo(() => (splits ?? []).filter((s): s is Split => !!s), [splits])
  const events = useMemo(() => eventsBy ?? new Map<string, SplitEvent[]>(), [eventsBy])
  const owner = (name?.trim() || 'Your friend').split(' ')[0]
  const find = (id: string) => list.find((s) => s.id === id)
  const home = () => setPage({ kind: 'home' })

  let body: ReactNode = null
  if (page.kind === 'home') body = <Home splits={list} events={events} byId={byId} onOpen={(id) => setPage({ kind: 'detail', id })} onNew={() => setPage({ kind: 'edit' })} onConfirm={(id, person) => setPage({ kind: 'confirm', id, person })} />
  if (page.kind === 'edit')
    body = (
      <Editor
        key={page.id ?? page.expenseId ?? 'new'}
        split={page.id ? find(page.id) : undefined}
        expenseId={page.expenseId}
        past={pastPeople(list)}
        byId={byId}
        owner={owner}
        onBack={() => (page.id ? setPage({ kind: 'detail', id: page.id }) : p.expense && page.expenseId ? goBack() : home())}
        onSaved={(s, isNew) => setPage(isNew ? { kind: 'share', id: s.id } : { kind: 'detail', id: s.id })}
        onDeleted={home}
      />
    )
  if (page.kind === 'detail') {
    const s = find(page.id)
    if (s) body = <Detail split={s} events={events.get(s.id) ?? []} onBack={p.split === s.id ? goBack : home} onEdit={() => setPage({ kind: 'edit', id: s.id })} onShare={(person) => setPage({ kind: 'share', id: s.id, person })} onConfirm={(person) => setPage({ kind: 'confirm', id: s.id, person })} />
  }
  if (page.kind === 'share') {
    const s = find(page.id)
    if (s) body = <ShareSplit split={s} events={events.get(s.id) ?? []} owner={owner} first={page.person} onBack={() => setPage({ kind: 'detail', id: s.id })} />
  }
  if (page.kind === 'confirm') {
    const s = find(page.id)
    if (s) body = <Confirm split={s} events={events.get(s.id) ?? []} personId={page.person} onBack={() => setPage({ kind: 'detail', id: s.id })} />
  }
  return (
    <Screen maxWidth={560}>
      <View style={{ gap: 16 }}>{body ?? <Header title="Splits with friends" onBack={home} />}</View>
    </Screen>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Small parts

function Header({ title, sub, onBack, right }: { title: string; sub?: string; onBack: () => void; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, marginBottom: 4 }}>
      <View style={{ width: 44 }}>
        <IconChip label="Back" onPress={onBack}><ArrowLeft size={20} color={V2.ink} strokeWidth={1.8} /></IconChip>
      </View>
      <View style={{ flex: 1, alignItems: 'center', minWidth: 0 }}>
        <Txt weight="semibold" size={17} numberOfLines={1}>{title}</Txt>
        {!!sub && <Txt size={13} color={V2.muted} numberOfLines={1}>{sub}</Txt>}
      </View>
      <View style={{ width: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  )
}

function Avatar({ name, me, size = 42 }: { name: string; me?: boolean; size?: number }) {
  const c = avatarColors(name, me)
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Txt weight="semibold" size={Math.round(size * 0.4)} color={c.ink}>{(me ? 'Y' : name.trim()[0] ?? '?').toUpperCase()}</Txt>
    </View>
  )
}

type Tone = 'green' | 'amber' | 'red' | 'blue' | 'grey'
const PILL: Record<Tone, { bg: string; ink: string }> = {
  green: tones({ bg: '#E3EFE8', ink: '#2B6748' }),
  amber: tones({ bg: '#F7EBD3', ink: '#875711' }),
  red: tones({ bg: '#F7E0DB', ink: '#B9432F' }),
  blue: tones({ bg: '#E3E9FA', ink: '#3F5BB0' }),
  grey: tones({ bg: '#EEF0EE', ink: '#5B655F' }),
}
function Pill({ tone, children }: { tone: Tone; children: string }) {
  return (
    <View style={{ height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: PILL[tone].bg, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Txt weight="semibold" size={12} color={PILL[tone].ink} numberOfLines={1}>{children}</Txt>
    </View>
  )
}

function Box({ on, round }: { on: boolean; round?: boolean }) {
  return (
    <View style={{ width: 24, height: 24, borderRadius: round ? 12 : 7, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? V2.green : V2.card, borderWidth: on ? 0 : 1.5, borderColor: round ? fill('#A9B4AE') : fill('#C9D3CD') }}>
      {on && <Check size={15} color={V2.onGreen} strokeWidth={2.6} />}
    </View>
  )
}

function Big({ children, size = 52 }: { children: string; size?: number }) {
  return <Txt weight="semibold" size={size} color={V2.onGreen} numberOfLines={1} adjustsFontSizeToFit style={[{ letterSpacing: -size * 0.045, lineHeight: size * 1.08 }, num]}>{children}</Txt>
}

function SplitIcon({ split, byId }: { split: Split; byId: Map<string, Category> }) {
  const c = split.categoryId ? byId.get(split.categoryId) : undefined
  if (c) return <KindDisc category={c} byId={byId} />
  return (
    <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: fill('#E3EFE8'), alignItems: 'center', justifyContent: 'center' }}>
      <Users size={19} color={V2.greenInk} />
    </View>
  )
}

// ---------------------------------------------------------------------------------------------------------------

function Home({ splits, events, byId, onOpen, onNew, onConfirm }: { splits: Split[]; events: Map<string, SplitEvent[]>; byId: Map<string, Category>; onOpen: (id: string) => void; onNew: () => void; onConfirm: (id: string, person: string) => void }) {
  const friends = useMemo(() => friendBalances(splits, events).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)), [splits, events])
  const owed = friends.reduce((a, f) => a + Math.max(0, f.balance), 0)
  const owe = friends.reduce((a, f) => a + Math.max(0, -f.balance), 0)
  const claims = splits.flatMap((s) => {
    const sum = summarize(s, events.get(s.id) ?? [])
    return sum.claims.map((c) => ({ split: s, person: c.person, share: sum.shares.get(c.person.id) ?? 0 }))
  })

  return (
    <>
      <Header title="Splits with friends" onBack={goBack} right={<IconChip label="New split" onPress={onNew}><Plus size={20} color={V2.ink} strokeWidth={1.8} /></IconChip>} />
      <DarkCard gap={6}>
        <Txt size={15} color={PALE}>Friends owe you</Txt>
        <Big>{money(owed)}</Big>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          <Txt weight="semibold" size={15} color={V2.onGreen}>You owe {money(owe)}</Txt>
          <Txt size={14} color={PALE}>Net {money(Math.abs(owed - owe))} {owed - owe >= 0 ? 'to you' : 'from you'}</Txt>
        </View>
      </DarkCard>

      {splits.length === 0 && (
        <ACard gap={10}>
          <H2>Share a bill with friends</H2>
          <Txt size={15} color={V2.muted} style={{ lineHeight: 22 }}>Add who was there and how to split it. Each friend gets a link to see their share, no sign-in needed. When they pay, you confirm it here.</Txt>
          <Btn title="Split a bill" size="lg" onPress={onNew} />
        </ACard>
      )}

      {claims.length > 0 && (
        <View style={{ borderRadius: 22, backgroundColor: fill('#E6ECFB'), padding: 18, gap: 12, boxShadow: V2.shadow }}>
          <H2>Says they paid</H2>
          {claims.map((c) => (
            <View key={c.split.id + c.person.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={c.person.name} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="semibold" size={15} numberOfLines={1}>{c.person.name} paid {money(c.share)}</Txt>
                <Txt size={13} color={V2.muted} numberOfLines={1}>{c.split.title}, {day(c.split.date)}</Txt>
              </View>
              <Btn title="Confirm" onPress={() => onConfirm(c.split.id, c.person.id)} />
            </View>
          ))}
        </View>
      )}

      {friends.length > 0 && (
        <ACard gap={0}>
          <View style={{ marginBottom: 8 }}><H2>Friends</H2></View>
          {friends.map((f) => {
            const last = splits.find((s) => s.people.some((x) => !x.me && x.name.trim().toLowerCase() === f.name.trim().toLowerCase()))
            const sub = f.balance > 0 ? (f.claims > 0 ? `Owes you, ${f.claims} marked paid` : `Owes you for ${f.open} split${f.open === 1 ? '' : 's'}`) : f.balance < 0 ? `You owe them, ${inSentence(f.lastTitle)}` : 'All settled'
            return (
              <Pressable key={f.name} onPress={() => last && onOpen(last.id)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62 }}>
                <Avatar name={f.name} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt weight="semibold" size={15} numberOfLines={1}>{f.name}</Txt>
                  <Txt size={13} color={V2.muted} numberOfLines={1}>{sub}</Txt>
                </View>
                <Txt weight="semibold" size={15} color={f.balance > 0 ? V2.greenInk : f.balance < 0 ? V2.over : V2.muted} style={num}>{money(Math.abs(f.balance))}</Txt>
                <ChevronRight size={18} color={V2.muted} />
              </Pressable>
            )
          })}
        </ACard>
      )}

      {splits.length > 0 && (
        <View style={{ gap: 4, marginTop: 8 }}>
          <View style={{ marginBottom: 8 }}><H2>Recent splits</H2></View>
          {splits.map((s) => {
            const sum = summarize(s, events.get(s.id) ?? [])
            const iPaid = s.people.find((x) => x.me)?.id === s.paidBy
            const pill: [Tone, string] = sum.settled ? ['green', 'Settled'] : !iPaid ? ['red', `You owe ${money(sum.youOwe)}`] : sum.done > 0 ? ['amber', `${sum.done} of ${sum.owing} paid`] : ['amber', 'Waiting']
            return (
              <Pressable key={s.id} onPress={() => onOpen(s.id)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62 }}>
                <SplitIcon split={s} byId={byId} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt weight="semibold" size={15} numberOfLines={1}>{s.place ? `${s.title}, ${s.place}` : s.title}</Txt>
                  <Txt size={13} color={V2.muted} numberOfLines={1}>{day(s.date)}, {peopleLine(s.people, s.paidBy)}</Txt>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Txt weight="semibold" size={15} style={num}>{money(s.total)}</Txt>
                  <Pill tone={pill[0]}>{pill[1]}</Pill>
                </View>
              </Pressable>
            )
          })}
        </View>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------------------------------------------

const ME: SplitPerson = { id: 'me', name: 'You', me: true }

function Editor({ split, expenseId, past, byId, owner, onBack, onSaved, onDeleted }: { split?: Split; expenseId?: string; past: ReturnType<typeof pastPeople>; byId: Map<string, Category>; owner: string; onBack: () => void; onSaved: (s: Split, isNew: boolean) => void; onDeleted: () => void }) {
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
  const [filled, setFilled] = useState(false)
  if (expense && !split && !filled) {
    setFilled(true)
    setAmount(String(expense.amount))
    setDate(expense.date.slice(0, 10))
    setTitle(expense.notes?.trim() || category?.name || 'Bill')
  }

  const total = Number(amount) || 0
  const inSplit = people.filter((x) => !left.has(x.id))
  const shares = computeShares(total, method, inSplit)
  const shareOf = (id: string) => shares[inSplit.findIndex((x) => x.id === id)] ?? 0
  const iPaid = paidBy === ME.id
  const myShare = shareOf(ME.id)
  const payer = people.find((x) => x.id === paidBy)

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
      paidBy: inSplit.some((x) => x.id === paidBy) ? paidBy : ME.id,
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
      setError(errorText(e))
      setBusy(false)
    }
  }

  async function remove() {
    if (!split) return
    if (!(await confirm('Delete this split?', 'Your friends’ link stops working.'))) return
    await deleteSplit(split.id)
    onDeleted()
  }

  if (adding) return <AddPeople past={past} current={people} onBack={() => setAdding(false)} onDone={(picked) => { setPeople([...people, ...picked]); setAdding(false) }} />

  return (
    <>
      <Header title={split ? 'Edit split' : 'Split it'} sub={title && total ? `${title}, ${money(total)}` : undefined} onBack={onBack} />
      {expense ? (
        <ACard style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <KindDisc category={category} byId={byId} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt weight="semibold" size={16} numberOfLines={1}>{place || title}</Txt>
            <Txt size={13} color={V2.muted} numberOfLines={1}>{day(date)}, you paid with {PAYMENT_METHOD_LABELS[expense.paymentMethod] ?? 'cash'}</Txt>
          </View>
          <Txt weight="semibold" size={22} style={[{ letterSpacing: -0.4 }, num]}>{money(total)}</Txt>
        </ACard>
      ) : (
        <ACard gap={10}>
          <Txt weight="medium" size={13} color={V2.muted}>What was it for?</Txt>
          <Field value={title} onChangeText={setTitle} placeholder="Dinner" maxLength={60} style={{ backgroundColor: fill('#F3F4F1'), height: 50 }} />
          <Txt weight="medium" size={13} color={V2.muted}>Where (optional)</Txt>
          <Field value={place} onChangeText={setPlace} placeholder="Barbeque Nation" maxLength={60} style={{ backgroundColor: fill('#F3F4F1'), height: 50 }} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, gap: 6 }}>
              <Txt weight="medium" size={13} color={V2.muted}>Amount</Txt>
              <Field value={amount} onChangeText={(v) => setAmount(typedAmount(v))} placeholder="0" keyboardType="decimal-pad" style={{ backgroundColor: fill('#F3F4F1'), height: 50 }} />
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <Txt weight="medium" size={13} color={V2.muted}>Date</Txt>
              <Field value={date} onChangeText={(v) => setDate(v.replace(/[^\d-]/g, '').slice(0, 10))} placeholder="2026-12-24" style={{ backgroundColor: fill('#F3F4F1'), height: 50 }} />
            </View>
          </View>
        </ACard>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
        <H2>Who was there?</H2>
        <Pressable onPress={() => setAdding(true)} accessibilityRole="button" style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
          <Plus size={17} color={V2.ink} strokeWidth={2} />
          <Txt weight="semibold" size={15}>Add people</Txt>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {people.map((x) => (
          <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingLeft: 4, paddingRight: x.me ? 14 : 4, borderRadius: 22, backgroundColor: V2.card }}>
            <Avatar name={x.name} me={x.me} size={34} />
            <Txt weight="semibold" size={15}>{x.name}</Txt>
            {!x.me && (
              <Pressable onPress={() => { setPeople(people.filter((y) => y.id !== x.id)); if (paidBy === x.id) setPaidBy(ME.id) }} accessibilityRole="button" accessibilityLabel={`Remove ${x.name}`} style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}>
                <X size={15} color={V2.muted} />
              </Pressable>
            )}
          </View>
        ))}
      </View>

      {people.length > 1 && (
        <>
          <View style={{ marginTop: 8 }}><H2>Who paid?</H2></View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {people.map((x) => (
              <Pressable key={x.id} onPress={() => setPaidBy(x.id)} accessibilityRole="button" accessibilityState={{ selected: paidBy === x.id }} style={{ height: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center', backgroundColor: paidBy === x.id ? V2.green : V2.card }}>
                <Txt weight="semibold" size={14} color={paidBy === x.id ? V2.onGreen : V2.ink}>{x.me ? 'You' : x.name}</Txt>
              </Pressable>
            ))}
          </View>
        </>
      )}

      <View style={{ marginTop: 8 }}><H2>How to split</H2></View>
      <Seg value={method} label="How to split" onChange={(m) => { setMethod(m); setTyped({}); setPeople(people.map((x) => ({ ...x, value: undefined }))) }} options={(['equal', 'exact', 'percent', 'shares'] as const).map((m) => [m, methodLabel[m]] as const)} />

      <ACard gap={0}>
        {people.map((x) => {
          const on = !left.has(x.id)
          return (
            <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 }}>
              <Avatar name={x.name} me={x.me} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="semibold" size={15} numberOfLines={1}>{x.name}</Txt>
                <Txt size={13} color={V2.muted} numberOfLines={1}>{x.me ? 'Your share' : x.id === paidBy ? 'Paid the bill' : x.phone ? 'From contacts' : 'Added by you'}</Txt>
              </View>
              {method === 'equal' ? (
                <>
                  <Txt weight="semibold" size={15} color={on ? V2.ink : V2.muted} style={num}>{money(on ? shareOf(x.id) : 0)}</Txt>
                  <Pressable
                    onPress={() => { const n = new Set(left); if (on) n.add(x.id); else n.delete(x.id); setLeft(n) }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${x.name} is in this split`}
                    style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}
                  >
                    <Box on={on} />
                  </Pressable>
                </>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {method !== 'exact' && <Txt size={13} color={V2.muted} style={num}>{money(shareOf(x.id))}</Txt>}
                  <TextInput
                    accessibilityLabel={`${x.name}: ${method === 'exact' ? 'amount' : method === 'percent' ? 'percent' : 'shares'}`}
                    keyboardType="decimal-pad"
                    value={typed[x.id] ?? (x.value == null ? '' : String(x.value))}
                    placeholder={method === 'shares' ? '1' : '0'}
                    placeholderTextColor={ink('#8A948E')}
                    onChangeText={(t) => { const v = typedAmount(t); setTyped({ ...typed, [x.id]: v }); setPeople(people.map((y) => (y.id === x.id ? { ...y, value: amountValue(v) } : y))) }}
                    style={[NO_OUTLINE, { width: 104, height: 40, borderRadius: 12, backgroundColor: fill('#F3F4F1'), paddingHorizontal: 12, textAlign: 'right', fontFamily: FONT.semibold, fontSize: 15, color: V2.ink }]}
                  />
                  {method !== 'exact' && <Txt size={13} color={V2.muted} style={{ width: 14 }}>{method === 'percent' ? '%' : '×'}</Txt>}
                </View>
              )}
            </View>
          )
        })}
      </ACard>

      {people.length > 1 && total > 0 && (
        <DarkCard gap={6}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Txt size={15} color={PALE}>{iPaid ? 'They owe you' : `You owe ${payer?.name ?? 'them'}`}</Txt>
            <Txt weight="semibold" size={28} color={V2.onGreen} style={[{ letterSpacing: -0.8 }, num]}>{money(iPaid ? Math.max(0, total - myShare) : myShare)}</Txt>
          </View>
          <Txt size={14} color={PALE}>{iPaid ? `Your own share is ${money(myShare)}` : `${payer?.name ?? 'They'} paid ${money(total)}`}</Txt>
        </DarkCard>
      )}

      {!!error && <Txt size={14} color={V2.over} accessibilityRole="alert">{error}</Txt>}
      <Btn title={split ? 'Save' : 'Save and share'} size="lg" onPress={save} disabled={busy} />
      {split && (
        <Pressable onPress={remove} accessibilityRole="button" style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Txt weight="semibold" size={15} color={V2.over}>Delete this split</Txt>
        </Pressable>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------------------------------------------

function AddPeople({ past, current, onBack, onDone }: { past: ReturnType<typeof pastPeople>; current: SplitPerson[]; onBack: () => void; onDone: (people: SplitPerson[]) => void }) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<Map<string, SplitPerson>>(new Map())
  const key = (x: SplitPerson) => x.name.trim().toLowerCase()
  const taken = new Set(current.map(key))
  const before = past.filter((x) => !taken.has(key(x.person)) && (!q || x.person.name.toLowerCase().includes(q.toLowerCase())))
  const typed = q.trim()
  const canAdd = typed.length > 0 && !/^\+?[\d\s-]+$/.test(typed) && !taken.has(typed.toLowerCase()) && !past.some((x) => key(x.person) === typed.toLowerCase())
  const [contacts, setContacts] = useState<SplitPerson[]>([])
  const extra = [...picked.values()].filter((x) => !past.some((y) => key(y.person) === key(x)) && !contacts.some((y) => key(y) === key(x)))
  const toggle = (x: SplitPerson) => {
    const n = new Map(picked)
    if (n.has(key(x))) n.delete(key(x))
    else n.set(key(x), { id: newPersonId(), name: x.name.trim(), phone: x.phone })
    setPicked(n)
  }
  const row = (x: SplitPerson, sub: string) => (
    <Pressable key={key(x)} onPress={() => toggle(x)} accessibilityRole="checkbox" accessibilityState={{ checked: picked.has(key(x)) }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 }}>
      <Avatar name={x.name} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt weight="semibold" size={15} numberOfLines={1}>{x.name}</Txt>
        <Txt size={13} color={V2.muted} numberOfLines={1}>{sub}</Txt>
      </View>
      <Box on={picked.has(key(x))} round />
    </Pressable>
  )
  return (
    <>
      <Header title="Add people" sub={`${picked.size} picked`} onBack={onBack} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 50, borderRadius: 25, backgroundColor: V2.card, paddingHorizontal: 16 }}>
        <Search size={19} color={V2.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search or type a name" placeholderTextColor={ink('#6F7A73')} autoFocus style={[NO_OUTLINE, { flex: 1, fontFamily: FONT.regular, fontSize: 16, color: V2.ink }]} />
      </View>
      {canAdd && (
        <ACard gap={0} style={{ paddingVertical: 6 }}>
          <Pressable onPress={() => { toggle({ id: '', name: typed }); setQ('') }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: fill('#E3EFE8'), alignItems: 'center', justifyContent: 'center' }}><Plus size={19} color={V2.greenInk} /></View>
            <Txt weight="semibold" size={15}>Add “{typed}”</Txt>
          </Pressable>
        </ACard>
      )}
      {extra.length > 0 && (
        <>
          <Txt weight="medium" size={14} color={V2.muted}>New</Txt>
          <ACard gap={0} style={{ paddingVertical: 4 }}>{extra.map((x) => row(x, 'Added by you'))}</ACard>
        </>
      )}
      {before.length > 0 && (
        <>
          <Txt weight="medium" size={14} color={V2.muted}>Split with you before</Txt>
          <ACard gap={0} style={{ paddingVertical: 4 }}>{before.map((x) => row(x.person, `${x.count} split${x.count === 1 ? '' : 's'} together`))}</ACard>
        </>
      )}
      <Txt weight="medium" size={14} color={V2.muted}>From your contacts</Txt>
      {contacts.length > 0 && <ACard gap={0} style={{ paddingVertical: 4 }}>{contacts.map((x) => row(x, showPhone(x.phone)))}</ACard>}
      <ContactForm
        taken={new Set([...taken, ...past.map((x) => key(x.person)), ...[...picked.keys()]])}
        onAdd={(x) => {
          setContacts([...contacts, x])
          setPicked(new Map(picked).set(key(x), x))
        }}
      />
      <Txt size={13} color={V2.muted} style={{ lineHeight: 19 }}>People who are not on Faithful Portion still get a link. They can see the split without signing in.</Txt>
      <Btn title={picked.size === 0 ? 'Add people' : `Add ${picked.size} ${picked.size === 1 ? 'person' : 'people'}`} size="lg" disabled={picked.size === 0} onPress={() => onDone([...picked.values()])} />
    </>
  )
}

/**
 * Add someone from your contacts: iPhone and Android offer your contacts above the keyboard for these boxes
 * (the app itself never reads your contact list), or type them in.
 */
function ContactForm({ taken, onAdd }: { taken: Set<string>; onAdd: (p: SplitPerson) => void }) {
  const [name, setName] = useState('')
  const [tel, setTel] = useState('')
  const [error, setError] = useState('')
  const box = [NO_OUTLINE, { height: 48, borderRadius: 14, backgroundColor: fill('#F3F4F1'), paddingHorizontal: 14, fontFamily: FONT.regular, fontSize: 16, color: V2.ink }]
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
    <ACard gap={10}>
      <Txt size={13} color={V2.muted} style={{ lineHeight: 19 }}>Tap Name and pick a contact from the suggestions above the keyboard (on the web: AutoFill › Contact), or type it in.</Txt>
      <TextInput value={name} onChangeText={setName} placeholder="Name" placeholderTextColor={ink('#6F7A73')} accessibilityLabel="Name" autoComplete="name" textContentType="name" maxLength={60} style={box} />
      <TextInput value={tel} onChangeText={setTel} placeholder="Phone, for WhatsApp (optional)" placeholderTextColor={ink('#6F7A73')} accessibilityLabel="Phone number" autoComplete="tel" textContentType="telephoneNumber" keyboardType="phone-pad" maxLength={24} onSubmitEditing={add} style={box} />
      {!!error && <Txt size={13} color={V2.over} accessibilityRole="alert">{error}</Txt>}
      <Btn tone="pale" title="Add this person" icon={<Plus size={16} color={V2.ink} strokeWidth={2} />} onPress={add} />
    </ACard>
  )
}

// ---------------------------------------------------------------------------------------------------------------

function ShareSplit({ split, events, owner, first, onBack }: { split: Split; events: SplitEvent[]; owner: string; first?: string; onBack: () => void }) {
  const others = split.people.filter((x) => !x.me && x.id !== split.paidBy)
  const shares = summarize(split, []).shares
  const [to, setTo] = useState(first ?? others[0]?.id)
  const person = others.find((x) => x.id === to) ?? others[0]
  const link = person ? splitLink(split, person.id) : ''
  const initial = person ? shareMessage(split, shares.get(person.id) ?? 0, money, link) : ''
  const [edited, setEdited] = useState<Record<string, string>>({})
  const message = person ? (edited[person.id] ?? initial) : ''
  const [copied, setCopied] = useState(false)
  const web = Platform.OS === 'web'

  // The picture: on the web it is drawn ahead of time (browsers only open the share list straight after a tap);
  // in the app the card on screen is captured when you send it.
  const words = splitPictureText(split, events, money)
  const wordsKey = JSON.stringify(words)
  const [picture, setPicture] = useState<{ file: File; url: string } | null>(null)
  const card = useRef<ComponentRef<typeof View>>(null)
  const [shareError, setShareError] = useState('')
  useEffect(() => {
    if (!web) return
    let url = ''
    let live = true
    drawSplitPicture(JSON.parse(wordsKey) as SplitPictureText, Asset.fromModule(LOGO).uri)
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
  }, [web, wordsKey])
  const withPicture = !web || canSharePicture(picture?.file ?? null)

  async function sendWithPicture() {
    setShareError('')
    try {
      if (web) {
        if (picture && (await sharePicture(picture.file, message))) void markShared()
        return
      }
      const uri = await captureRef(card as unknown as Parameters<typeof captureRef>[0], { format: 'png', quality: 1, result: 'tmpfile' })
      if (Platform.OS === 'ios') {
        const done = await Share.share({ message, url: uri })
        if (done.action !== Share.sharedAction) return
      } else await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Send the picture' })
      void markShared()
    } catch {
      setShareError('Could not share the picture. Send the message on its own instead.')
    }
  }

  async function markShared() {
    if (!person || split.sharedAt?.[person.id]) return
    try {
      await saveSplit({ ...split, sharedAt: { ...split.sharedAt, [person.id]: new Date().toISOString() } }, owner, getCurrency().code)
    } catch {
      // Sharing still works; only the "shared" note is missing.
    }
  }

  const openWhatsApp = () => {
    void Linking.openURL(whatsappLink(message, person?.phone))
    void markShared()
  }

  if (!person)
    return (
      <>
        <Header title="Share the split" onBack={onBack} />
        <ACard><Txt size={15} color={V2.muted}>{split.paidBy === 'me' ? 'Add someone to this split to share it.' : 'Someone else paid this bill, so there is nobody to send it to.'}</Txt></ACard>
      </>
    )

  return (
    <>
      <Header title="Share the split" sub={`${split.title}, ${money(split.total)}`} onBack={onBack} />
      <Txt weight="medium" size={14} color={V2.muted}>Send to</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {others.map((x) => (
          <Pressable key={x.id} onPress={() => setTo(x.id)} accessibilityRole="button" accessibilityState={{ selected: x.id === person.id }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingLeft: 4, paddingRight: 14, borderRadius: 22, backgroundColor: V2.card, borderWidth: 2, borderColor: x.id === person.id ? V2.green : 'transparent' }}>
            <Avatar name={x.name} size={32} />
            <Txt weight="semibold" size={15}>{x.name}</Txt>
            {split.sharedAt?.[x.id] && <Check size={15} color={V2.greenInk} />}
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt weight="semibold" size={14}>Message</Txt>
        <Txt size={13} color={V2.muted}>You can edit it</Txt>
      </View>
      <TextInput
        multiline
        value={message}
        onChangeText={(t) => setEdited({ ...edited, [person.id]: t })}
        accessibilityLabel="Message"
        style={[NO_OUTLINE, { minHeight: 300, borderRadius: 22, backgroundColor: V2.card, padding: 18, fontFamily: FONT.regular, fontSize: 15, lineHeight: 22, color: V2.ink, textAlignVertical: 'top' }]}
      />
      <ACard style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: fill('#E3EFE8'), alignItems: 'center', justifyContent: 'center' }}><Eye size={19} color={V2.greenInk} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt weight="semibold" size={15}>What {person.name} will see</Txt>
          <Txt size={13} color={V2.muted} style={{ lineHeight: 18 }}>Their share, who was there and the bill total. Not your other money.</Txt>
        </View>
      </ACard>
      {(!web || picture) && (
        <>
          <Txt weight="semibold" size={14}>Picture</Txt>
          <View style={{ alignSelf: 'center', width: '100%', maxWidth: 300 }}>
            {picture ? (
              <Image source={{ uri: picture.url }} accessibilityLabel={`${words.title}, total ${words.total}. ${words.owing}${words.settled ? '' : `, ${words.amount}`}.`} style={{ width: '100%', aspectRatio: 1, borderRadius: 22 }} />
            ) : (
              <View ref={card} collapsable={false}><PictureCard words={words} /></View>
            )}
          </View>
        </>
      )}
      {withPicture && (
        <>
          <Btn title="Send with the picture" size="lg" icon={<Share2 size={18} color={V2.onGreen} />} onPress={() => void sendWithPicture()} />
          <Txt size={13} color={V2.muted} style={{ textAlign: 'center', lineHeight: 19 }}>
            {Platform.OS === 'android' ? 'This sends the picture. Send the words with “Message only”.' : `Choose WhatsApp, then ${person.name}.${web ? ' If the words do not come along, paste them: they are already copied.' : ''}`}
          </Txt>
        </>
      )}
      {!withPicture && <Btn title="Send on WhatsApp" size="lg" icon={<MessageCircle size={19} color={V2.onGreen} />} onPress={openWhatsApp} />}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {withPicture && <Btn flex tone="white" size="lg" title="Message only" icon={<MessageCircle size={18} color={V2.ink} />} onPress={openWhatsApp} />}
        <Btn
          flex
          tone="white"
          size="lg"
          title={web ? (copied ? 'Copied' : 'Copy link') : 'Send link'}
          icon={copied ? <Check size={18} color={V2.ink} /> : <Copy size={18} color={V2.ink} />}
          onPress={async () => {
            if (web) {
              await navigator.clipboard?.writeText(link)
              setCopied(true)
              setTimeout(() => setCopied(false), 1800)
            } else await Share.share({ message: link })
            void markShared()
          }}
        />
        {!withPicture && picture && (
          <Btn
            flex
            tone="white"
            size="lg"
            title="Save picture"
            icon={<Download size={18} color={V2.ink} />}
            onPress={() => {
              const a = document.createElement('a')
              a.href = picture.url
              a.download = 'split.png'
              a.click()
            }}
          />
        )}
      </View>
      {!!shareError && <Txt size={14} color={V2.over} accessibilityRole="alert">{shareError}</Txt>}
    </>
  )
}

/** The picture sent with a split, the same card the web app draws (src/lib/splitPicture.ts). */
function PictureCard({ words }: { words: SplitPictureText }) {
  return (
    <View style={{ aspectRatio: 1, backgroundColor: fill('#DCECE2'), padding: 18, justifyContent: 'space-between' }}>
      <View style={{ flex: 1, backgroundColor: V2.card, borderRadius: 16, paddingTop: 16, paddingHorizontal: 14, paddingBottom: 13, justifyContent: 'space-between' }}>
        <View style={{ paddingHorizontal: 4 }}>
          <Txt weight="medium" size={11} color={V2.muted}>We split</Txt>
          <Txt weight="semibold" size={23} numberOfLines={1} adjustsFontSizeToFit>{words.title}</Txt>
          {!!words.place && <Txt size={11} color={V2.muted} numberOfLines={1}>{words.place}</Txt>}
        </View>
        <View style={{ paddingHorizontal: 4 }}>
          <Txt weight="medium" size={11} color={V2.muted}>Total bill</Txt>
          <Txt weight="semibold" size={29} numberOfLines={1} adjustsFontSizeToFit style={num}>{words.total}</Txt>
        </View>
        <View style={{ backgroundColor: V2.green, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Txt weight="medium" size={11} color="#D5E8DC">{words.owing}</Txt>
          <Txt weight="semibold" size={24} color={V2.onGreen} numberOfLines={1} adjustsFontSizeToFit style={num}>{words.settled ? 'Thank you!' : words.amount}</Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 14 }}>
        <Image source={LOGO} style={{ width: 20, height: 20, borderRadius: 5 }} />
        <Txt weight="medium" size={11}>{PICTURE_FOOTER}</Txt>
      </View>
    </View>
  )
}

// ---------------------------------------------------------------------------------------------------------------

function Detail({ split, events, onBack, onEdit, onShare, onConfirm }: { split: Split; events: SplitEvent[]; onBack: () => void; onEdit: () => void; onShare: (person?: string) => void; onConfirm: (person: string) => void }) {
  const sum = summarize(split, events)
  const me = split.people.find((x) => x.me)
  const iPaid = me?.id === split.paidBy
  const payer = split.people.find((x) => x.id === split.paidBy)
  const [busy, setBusy] = useState(false)
  const rank = { received: 0, says_paid: 1, waiting: 2, yours: 3, paid_bill: 4 } as const
  const pieces = split.people.filter((x) => x.id !== split.paidBy && (iPaid || x.me)).map((x) => personStatus(split, x, events).kind).sort((a, b) => rank[a] - rank[b])
  const rows = [...split.people].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0) || rank[personStatus(split, a, events).kind] - rank[personStatus(split, b, events).kind])
  const pending = split.people.filter((x) => !x.me && x.id !== split.paidBy && personStatus(split, x, events).kind !== 'received').map((x) => x.id)

  async function receive(ids: string[]) {
    setBusy(true)
    try {
      for (const id of ids) await recordReceived(split.id, id)
    } finally {
      setBusy(false)
    }
  }

  const nameOf = (id: string) => split.people.find((x) => x.id === id)?.name ?? 'Someone'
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
    <>
      <Header title={split.title} sub={day(split.date)} onBack={onBack} right={<IconChip label="Edit split" onPress={onEdit}><Pencil size={18} color={V2.ink} strokeWidth={1.8} /></IconChip>} />
      <DarkCard gap={6}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Txt size={14} color={PALE} numberOfLines={1} style={{ flexShrink: 1 }}>{split.place ?? split.title}</Txt>
          <Txt size={14} color={PALE}>{iPaid ? `You paid ${money(split.total)}` : `${payer?.name} paid ${money(split.total)}`}</Txt>
        </View>
        <Big>{money(iPaid ? sum.toCome : sum.youOwe)}</Big>
        <Txt weight="semibold" size={15} color={V2.onGreen}>{iPaid ? `still to come back, of ${money(sum.othersOwe)}` : sum.youOwe > 0 ? `you owe ${payer?.name}` : 'all paid'}</Txt>
        {pieces.length > 0 && (
          <View accessible accessibilityRole="image" accessibilityLabel={`${sum.done} of ${sum.owing} paid`} style={{ flexDirection: 'row', gap: 4, marginTop: 8 }}>
            {pieces.map((k, i) => <View key={i} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: k === 'received' ? V2.onGreen : k === 'says_paid' ? '#A9C4F5' : 'rgba(255,255,255,0.2)' }} />)}
          </View>
        )}
      </DarkCard>

      <ACard gap={0}>
        <View style={{ marginBottom: 8 }}><H2>Who owes what</H2></View>
        {rows.map((x) => {
          const st = personStatus(split, x, events)
          const pill: [Tone, string] =
            st.kind === 'paid_bill' ? ['grey', x.me ? 'Your share' : 'Paid the bill']
            : st.kind === 'yours' ? ['grey', 'Your share']
            : st.kind === 'received' ? ['green', x.me ? `Paid ${day(st.at)}` : `Received ${day(st.at)}`]
            : st.kind === 'says_paid' ? ['blue', 'Says they paid you']
            : ['amber', waitingLabel(st.since)]
          return (
            <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 70 }}>
              <Avatar name={x.name} me={x.me} />
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Txt weight="semibold" size={15} numberOfLines={1}>{x.me ? 'You' : x.name}</Txt>
                <Pill tone={pill[0]}>{pill[1]}</Pill>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Txt weight="semibold" size={15} style={num}>{money(sum.shares.get(x.id) ?? 0)}</Txt>
                {iPaid && st.kind === 'says_paid' && <Btn title="Yes, received" onPress={() => onConfirm(x.id)} />}
                {iPaid && st.kind === 'waiting' && <Btn tone="pale" title={st.since ? 'Remind' : 'Share'} onPress={() => onShare(x.id)} />}
                {!iPaid && x.me && st.kind === 'yours' && <Btn title="I paid it" disabled={busy} onPress={() => receive([x.id])} />}
              </View>
            </View>
          )
        })}
      </ACard>

      {activity.length > 0 && (
        <ACard gap={0}>
          <View style={{ marginBottom: 8 }}><H2>Activity</H2></View>
          {activity.map((a, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 42 }}>
              <Txt size={15} style={{ flexShrink: 1 }}>{a.text}</Txt>
              <Txt size={13} color={V2.muted}>{day(a.at)}</Txt>
            </View>
          ))}
        </ACard>
      )}

      {iPaid && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn flex tone="pale" size="lg" title="Share again" icon={<Share2 size={18} color={V2.ink} />} onPress={() => onShare()} />
          <Btn flex tone="white" size="lg" title="All received" disabled={busy || pending.length === 0} onPress={() => receive(pending)} />
        </View>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------------------------------------------

function Confirm({ split, events, personId, onBack }: { split: Split; events: SplitEvent[]; personId: string; onBack: () => void }) {
  const person = split.people.find((x) => x.id === personId)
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

  const when = st?.kind === 'says_paid' ? format(parseISO(st.at), 'd MMM, h:mm a').replace('AM', 'am').replace('PM', 'pm') : null
  return (
    <>
      <Header title={`${person.name} paid?`} sub={`${split.title}, ${day(split.date)}`} onBack={onBack} />
      <View style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
        <Avatar name={person.name} size={80} />
        <Txt weight="semibold" size={21} style={{ marginTop: 12, textAlign: 'center', letterSpacing: -0.3 }}>{st?.kind === 'received' ? `You received it from ${person.name}` : `${person.name} says they paid you`}</Txt>
        <Txt weight="semibold" size={44} style={[{ letterSpacing: -1.8 }, num]}>{money(share)}</Txt>
        {when && <Txt size={14} color={V2.muted}>Marked {when}{note ? `, by ${PAID_METHOD_LABEL[note.method]}` : ''}</Txt>}
      </View>
      <ACard gap={10}>
        {!!note?.note && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
            <Txt size={14} color={V2.muted}>Their note</Txt>
            <Txt weight="medium" size={14} style={{ flexShrink: 1, textAlign: 'right' }}>“{note.note}”</Txt>
          </View>
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
          <Txt size={14} color={V2.muted}>Where it goes</Txt>
          <Txt weight="medium" size={14} style={{ flexShrink: 1, textAlign: 'right' }}>Closes their share of this split</Txt>
        </View>
      </ACard>
      <Txt size={14} color={V2.muted} style={{ textAlign: 'center', lineHeight: 20, paddingHorizontal: 8 }}>Check your bank or UPI app first. Once you confirm, {person.name} sees it as received.</Txt>
      <Btn title="Yes, I received it" size="lg" icon={<Check size={18} color={V2.onGreen} />} disabled={busy || st?.kind === 'received'} onPress={() => answer('received')} />
      {st?.kind === 'says_paid' && <Btn title="Not received yet" tone="white" size="lg" disabled={busy} onPress={() => answer('not_received')} />}
    </>
  )
}
