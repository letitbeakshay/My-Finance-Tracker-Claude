/**
 * The Analytics sections of the V2 boards on the phone (canvas: New: Analytics, sections; New: Savings, loans
 * and cards). They sit under the Analytics header and tabs. The web app has the same in
 * src/components/insights/sections.tsx. Each only re-presents the records; the forms are the existing ones.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { Pressable, ScrollView, Share, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { format, isSameMonth, parseISO } from 'date-fns'
import { ArrowDownLeft, Check, ChevronLeft, ChevronRight, CreditCard, FileUp, Pencil, Plus, Search, Share2, Wallet, X } from 'lucide-react-native'
import { reflectionRepo, settingsRepo } from '@shared/db/repository'
import { useLoans, usePaymentAccounts, useAllPaymentAccounts, useReflections, useSavingsPlans, useSplitEvents, useSplits } from '@shared/hooks/useLiveData'
import { formatCurrency } from '@shared/lib/currency'
import { categoryPath } from '@shared/lib/categoryTree'
import { loanStats } from '@shared/lib/loanMath'
import { earnedOnly, pendingReimbursements, personalOnly, reimbursableIds, waitingLine } from '@shared/lib/reimbursement'
import { kindMeta, planProgress, planWhere } from '@shared/lib/savings'
import { VERSES, verseOfTheDay } from '@shared/lib/scripture'
import { pendingSplits } from '@shared/lib/splits'
import { buildReport, debtSummary, monthPlan } from '@shared/lib/stewardship'
import { ACCOUNT_ICONS } from '@shared/lib/dataIcons'
import { PAYMENT_METHOD_LABELS, type Expense, type Income, type PaymentAccount, type SavingsPlan } from '@shared/types'
import { NO_OUTLINE, Txt } from '@/components/ui'
import { V2 } from '@/components/addkit'
import { ACard, BigAmount, Btn, DarkCard, FactBox, GoalBar, H2, Head, HeroBar, KindDisc, Necessary, PALE, Seg } from '@/components/analytics'
import { ReceivedForm } from '@/components/sections/Reimbursements'
import { KindIcon, PlanForm } from '@/components/sections/Savings'
import { AccountForm } from '@/components/sections/Accounts'
import { LoanForm } from '@/components/LoanForm'
import { useMonth } from '@/lib/month'
import { FONT } from '@/theme'
import { fill, ink, tones } from '@shared/lib/tones'

const num = { fontVariant: ['tabular-nums' as const] }
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)
const openExpense = (e: Expense) => router.push({ pathname: '/add', params: { id: e.id } })

function Tinted({ color, children, gap = 14 }: { color: string; children: ReactNode; gap?: number }) {
  return (
    <ACard gap={gap} style={{ backgroundColor: color }}>
      {children}
    </ACard>
  )
}

function Quote({ text, refName }: { text: string; refName: string }) {
  return <Txt size={13} color={V2.muted} style={{ lineHeight: 18 }}>{`“${text}” ${refName}`}</Txt>
}

/* ───────────────────────── Stewardship ───────────────────────── */

export function StewardV2({ month }: { month: Date }) {
  const m = useMonth(month)
  const loans = useLoans()
  const reflections = useReflections()
  const settings = m.settings
  const plan = useMemo(() => (settings ? monthPlan(personalOnly(m.expenses, reimbursableIds(m.categories)), m.allIncomes, month, settings) : null), [m.expenses, m.allIncomes, m.categories, settings, month])
  const debt = useMemo(() => debtSummary(loans ?? []), [loans])
  if (!plan || !settings) return null
  const monthId = format(month, 'yyyy-MM')
  const verse = verseOfTheDay()
  const live = Math.max(0, 100 - settings.givingPercent - settings.savingPercent)
  const rows = [
    { label: 'Give', amount: plan.given, pct: plan.givenPct, goal: settings.givingPercent },
    { label: 'Save', amount: plan.saved, pct: plan.savedPct, goal: settings.savingPercent },
    { label: 'Live', amount: plan.lived, pct: plan.livedPct, goal: live },
  ]
  return (
    <View style={{ gap: 28 }}>
      <View style={{ gap: 8 }}>
        <Txt weight="medium" size={18} style={{ lineHeight: 26, letterSpacing: -0.3 }}>{verse.text}</Txt>
        <Txt size={14} color={V2.muted}>{verse.ref}</Txt>
      </View>

      <Tinted color={fill('#E9E5F8')}>
        <Head title="First fruits" sub={`${settings.givingPercent}% of what I receive, given first`} />
        {plan.income > 0 ? (
          <>
            <BigAmount value={formatCurrency(plan.given)} of={`of ${formatCurrency(plan.givingTarget)}`} size={34} color={V2.ink} ofColor={V2.muted} />
            <GoalBar height={10} value={pct(plan.given, plan.givingTarget)} label={`${formatCurrency(plan.given)} given of ${formatCurrency(plan.givingTarget)}`} />
            <Txt weight="medium" size={14}>{plan.givingRemaining <= 0 ? 'Given faithfully this month' : `${formatCurrency(plan.givingRemaining)} still to give this month`}</Txt>
          </>
        ) : (
          <Txt size={15} color={V2.muted}>Record your income and your first fruits are set aside for God before anything else.</Txt>
        )}
      </Tinted>

      <ACard gap={18}>
        <Head title="Give, save, live" sub="Give first, save second, live on the rest" />
        {plan.income > 0 ? (
          rows.map((r) => (
            <View key={r.label} style={{ gap: 5 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Txt weight="semibold" size={16}>{r.label}</Txt>
                <Txt weight="semibold" size={16} style={num}>{formatCurrency(r.amount)}</Txt>
              </View>
              <GoalBar value={r.pct} goal={r.goal} label={`${r.label}: ${r.pct} percent, goal ${r.goal} percent`} />
              <Txt size={13} color={V2.muted}>{r.pct}% of income, goal {r.goal}%</Txt>
            </View>
          ))
        ) : (
          <Txt size={15} color={V2.muted}>No income recorded for this month yet.</Txt>
        )}
      </ACard>

      <Tinted color={fill('#E6ECFB')} gap={12}>
        <Head title="Owe no one" sub="Loans I have borrowed" />
        {debt.owed <= 0 ? (
          <Txt weight="medium" size={16} color={V2.greenInk}>No outstanding debt. Praise God.</Txt>
        ) : (
          <>
            <BigAmount value={formatCurrency(debt.owed)} of="still owed" size={34} color={V2.ink} ofColor={V2.muted} />
            <GoalBar height={10} value={debt.paidPct} label={`${debt.paidPct} percent repaid`} />
            <Txt weight="medium" size={14}>{debt.paidPct}% repaid, {debt.count} open {debt.count === 1 ? 'loan' : 'loans'}</Txt>
          </>
        )}
        <Quote text={VERSES.oweNoOne.text} refName={VERSES.oweNoOne.ref} />
      </Tinted>

      <MyPlan givingPercent={settings.givingPercent} savingPercent={settings.savingPercent} pauseThreshold={settings.pauseThreshold} />

      <Necessary list={m.expenses.filter((e) => e.date.startsWith(monthId))} byId={m.byId} onSelect={openExpense} />

      <Accountability key={monthId} month={month} plan={plan} owed={debt.owed} saved={reflections?.find((r) => r.id === monthId)} />
    </View>
  )
}

function Field({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ gap: 4 }}>
      <Txt weight="semibold" size={15}>{label}</Txt>
      <Txt size={13} color={V2.muted}>{hint}</Txt>
      <TextInput value={value} onChangeText={(v) => onChange(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" accessibilityLabel={label} style={[{ height: 50, borderRadius: 16, backgroundColor: V2.card, paddingHorizontal: 16, fontSize: 16, color: V2.ink, fontFamily: FONT.regular, borderWidth: 1, borderColor: fill('#E2E8E4') }, NO_OUTLINE]} />
    </View>
  )
}

function MyPlan({ givingPercent, savingPercent, pauseThreshold }: { givingPercent: number; savingPercent: number; pauseThreshold: number }) {
  const [editing, setEditing] = useState(false)
  const [g, setG] = useState('')
  const [s, setS] = useState('')
  const [t, setT] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const gn = parseFloat(g)
  const sn = parseFloat(s)
  const valid = gn >= 0 && sn >= 0 && gn + sn <= 100
  async function save() {
    if (!valid) return
    setBusy(true)
    setError('')
    try {
      await settingsRepo.updatePlan({ givingPercent: gn, savingPercent: sn, pauseThreshold: parseFloat(t) || 0 })
      setEditing(false)
    } catch {
      setError('Could not save. Please check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <H2>My plan</H2>
        {!editing && (
          <Btn
            tone="white"
            title="Edit"
            icon={<Pencil size={16} color={V2.ink} />}
            onPress={() => {
              setG(String(givingPercent))
              setS(String(savingPercent))
              setT(String(pauseThreshold))
              setError('')
              setEditing(true)
            }}
          />
        )}
      </View>
      <Txt size={14} color={V2.muted} style={{ lineHeight: 20 }}>10% is the traditional tithe. Set what you have purposed in your heart (2 Corinthians 9:7).</Txt>
      {editing ? (
        <View style={{ gap: 16 }}>
          <Field label="Give first (%)" hint="Tithe and offerings, of income received" value={g} onChange={setG} />
          <Field label="Save (%)" hint="Set aside for the future" value={s} onChange={setS} />
          <Field label="Pause before wants over" hint="Ask “have I counted the cost?” first. 0 turns it off" value={t} onChange={setT} />
          {!!error && <Txt size={14} color={V2.over}>{error}</Txt>}
          {!valid && <Txt size={14} color={V2.over}>Giving and saving together can’t pass 100%.</Txt>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn flex tone="white" size="lg" title="Cancel" onPress={() => setEditing(false)} />
            <Btn flex size="lg" title="Save" onPress={save} disabled={!valid || busy} />
          </View>
        </View>
      ) : (
        <FactBox rows={[['Give first', `${givingPercent}%`], ['Save', `${savingPercent}%`], ['Pause before wants over', pauseThreshold > 0 ? formatCurrency(pauseThreshold) : 'Off']]} />
      )}
    </View>
  )
}

const PROMPTS = [
  { key: 'gratitude', label: 'What am I grateful to God for this month?' },
  { key: 'improve', label: 'Where did I spend unwisely, and what will I change?' },
  { key: 'commitment', label: 'My commitment before the Lord for next month' },
] as const

function Accountability({ month, plan, owed, saved }: { month: Date; plan: NonNullable<ReturnType<typeof monthPlan>>; owed: number; saved?: { gratitude?: string; improve?: string; commitment?: string } }) {
  const [values, setValues] = useState({ gratitude: saved?.gratitude ?? '', improve: saved?.improve ?? '', commitment: saved?.commitment ?? '' })
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  async function save() {
    setStatus('saving')
    try {
      await reflectionRepo.save({ id: format(month, 'yyyy-MM'), ...values })
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 8 }}>
        <H2>Monthly accountability</H2>
        <Txt size={14} color={V2.muted} style={{ lineHeight: 20 }}>{`“${VERSES.faithful.text}” ${VERSES.faithful.ref}`}</Txt>
      </View>
      {PROMPTS.map((p) => (
        <View key={p.key} style={{ gap: 8 }}>
          <Txt weight="semibold" size={16}>{p.label}</Txt>
          <TextInput
            multiline
            value={values[p.key]}
            onChangeText={(v) => {
              setValues({ ...values, [p.key]: v })
              setStatus('idle')
            }}
            accessibilityLabel={p.label}
            style={[{ minHeight: 86, borderRadius: 22, backgroundColor: V2.card, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: V2.ink, fontFamily: FONT.regular, textAlignVertical: 'top' }, NO_OUTLINE]}
          />
        </View>
      ))}
      {status === 'error' && <Txt size={14} color={V2.over}>Could not save. Please check your connection and try again.</Txt>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn flex tone="white" size="lg" title="Share report" icon={<Share2 size={18} color={V2.ink} />} onPress={() => Share.share({ message: buildReport(month, plan, owed, values) }).catch(() => {})} />
        <Btn flex size="lg" title={status === 'saved' ? 'Saved' : 'Save'} onPress={save} disabled={status === 'saving'} />
      </View>
    </View>
  )
}

/* ───────────────────────── Reimbursements ───────────────────────── */

export function ReimbV2() {
  const m = useMonth()
  const accounts = usePaymentAccounts()
  const [receiving, setReceiving] = useState<Expense | null>(null)
  const ids = useMemo(() => reimbursableIds(m.categories), [m.categories])
  const pending = useMemo(() => pendingReimbursements(m.expenses, ids).sort((a, b) => (a.date < b.date ? 1 : -1)), [m.expenses, ids])
  const splits = useSplits()
  const events = useSplitEvents()
  const owed = useMemo(() => (splits && events ? pendingSplits(splits, events, new Set(pending.map((e) => e.id))) : []), [splits, events, pending])
  const total = [...pending, ...owed].reduce((s, e) => s + e.amount, 0)
  return (
    <View style={{ gap: 28 }}>
      <DarkCard gap={8}>
        <Txt size={15} color={PALE}>Awaiting reimbursement</Txt>
        <BigAmount value={formatCurrency(total)} size={56} />
        <Txt size={15} color={PALE}>{waitingLine(pending.length, owed.length)}</Txt>
      </DarkCard>
      {ids.size === 0 && owed.length === 0 && <Txt size={15} color={V2.muted}>Mark a category as reimbursable in Settings, Categories, and what you spend there waits here until it is paid back.</Txt>}
      {pending.map((e) => (
        <View key={e.id} style={{ backgroundColor: V2.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 16, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Txt weight="semibold" size={16} numberOfLines={1}>{e.notes || categoryPath(m.byId.get(e.categoryId), m.byId)}</Txt>
              <Txt size={13} color={V2.muted}>{format(parseISO(e.date), 'd MMM')}</Txt>
            </View>
            <Txt weight="semibold" size={16} style={num}>{formatCurrency(e.amount)}</Txt>
          </View>
          <Btn size="lg" title="Mark received" onPress={() => setReceiving(e)} />
        </View>
      ))}
      {owed.length > 0 && (
        <View style={{ gap: 12 }}>
          <H2>Split with friends</H2>
          {owed.map(({ split, amount, people }) => (
            <Pressable key={split.id} onPress={() => router.push({ pathname: '/splits', params: { split: split.id } })} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: V2.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.8 : 1 })}>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Txt weight="semibold" size={16} numberOfLines={1}>{split.title}</Txt>
                <Txt size={13} color={V2.muted}>{format(parseISO(split.date), 'd MMM')}, {people} {people === 1 ? 'person' : 'people'} still to pay</Txt>
              </View>
              <Txt weight="semibold" size={16} style={num}>{formatCurrency(amount)}</Txt>
              <ChevronRight size={18} color={V2.muted} />
            </Pressable>
          ))}
        </View>
      )}
      {receiving && <ReceivedForm key={receiving.id} expense={receiving} banks={(accounts ?? []).filter((a) => a.type === 'bank_account')} onClose={() => setReceiving(null)} />}
    </View>
  )
}

/* ───────────────────────── Transactions, Income, Expenses ───────────────────────── */

type Row = { key: string; kind: 'expense' | 'income'; date: string; createdAt: number; expense?: Expense; income?: Income; name: string; sub: string; amount: number; tick?: boolean | null }

function SearchRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 25, paddingHorizontal: 18, backgroundColor: V2.card }}>
        <Search size={19} color={V2.muted} />
        <TextInput value={value} onChangeText={onChange} placeholder="Search" placeholderTextColor={ink('#66706A')} accessibilityLabel="Search" style={[{ flex: 1, height: 50, fontSize: 15, color: V2.ink, fontFamily: FONT.regular }, NO_OUTLINE]} />
        {value.length > 0 && (
          <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10}>
            <X size={17} color={V2.muted} />
          </Pressable>
        )}
      </View>
      <Btn tone="white" size="lg" title="Import" icon={<FileUp size={18} color={V2.ink} />} onPress={() => router.push('/import')} />
    </View>
  )
}

export function TxnsV2({ month, kind }: { month: Date; kind: 'all' | 'expense' | 'income' }) {
  const m = useMonth(month)
  const accounts = useAllPaymentAccounts()
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all')
  const [q, setQ] = useState('')
  const show = kind === 'all' ? filter : kind
  const accountMap = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a])), [accounts])
  const reimbursable = useMemo(() => reimbursableIds(m.categories), [m.categories])
  const monthExpenses = useMemo(() => m.expenses.filter((e) => isSameMonth(parseISO(e.date), month)), [m.expenses, month])
  const monthIncomes = useMemo(() => m.allIncomes.filter((i) => isSameMonth(parseISO(i.date), month)), [m.allIncomes, month])

  const days = useMemo(() => {
    const out: Row[] = []
    const label = (id: string | null | undefined, fallback?: string) => (id && accountMap.get(id)?.label) || fallback
    if (show !== 'income')
      for (const e of monthExpenses) out.push({ key: `e:${e.id}`, kind: 'expense', date: e.date, createdAt: e.createdAt, expense: e, name: m.byId.get(e.categoryId)?.name ?? 'Expense', sub: [label(e.accountId, PAYMENT_METHOD_LABELS[e.paymentMethod]), e.notes].filter(Boolean).join(', '), amount: e.amount, tick: e.pleasesGod })
    if (show !== 'expense') for (const i of monthIncomes) out.push({ key: `i:${i.id}`, kind: 'income', date: i.date, createdAt: i.createdAt, income: i, name: i.source, sub: [label(i.accountId), i.notes].filter(Boolean).join(', '), amount: i.amount })
    const s = q.trim().toLowerCase()
    const rows = out.filter((r) => !s || `${r.name} ${r.sub} ${r.amount}`.toLowerCase().includes(s)).sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
    const map = new Map<string, Row[]>()
    for (const r of rows) map.set(r.date, [...(map.get(r.date) ?? []), r])
    return [...map.entries()]
  }, [show, monthExpenses, monthIncomes, m.byId, accountMap, q])

  return (
    <View style={{ gap: 28 }}>
      {kind === 'income' && <IncomeCard month={month} incomes={earnedOnly(monthIncomes)} />}
      {kind === 'expense' && <ExpenseCard month={month} expenses={monthExpenses} reimbursable={reimbursable} />}
      <View style={{ gap: 10 }}>
        <SearchRow value={q} onChange={setQ} />
        {kind === 'all' && <Seg label="Show" value={filter} onChange={setFilter} options={[['all', 'All'], ['expense', 'Expenses'], ['income', 'Income']]} />}
      </View>
      {days.length === 0 ? (
        <Txt size={15} color={V2.muted} style={{ textAlign: 'center', paddingVertical: 24 }}>{q ? 'No matching transactions.' : kind === 'income' ? 'No income recorded this month.' : 'Nothing recorded this month yet.'}</Txt>
      ) : (
        days.map(([date, list]) => (
          <View key={date} style={{ marginTop: -8 }}>
            <Txt weight="medium" size={14} color={V2.muted} style={{ paddingBottom: 2 }}>{format(parseISO(date), 'd MMMM')}</Txt>
            {list.map((r) => (
              <Pressable key={r.key} onPress={() => (r.expense ? openExpense(r.expense) : router.push({ pathname: '/add', params: { incomeId: r.income!.id } }))} accessibilityRole="button" accessibilityLabel={`${r.name}, ${formatCurrency(r.amount)}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, opacity: pressed ? 0.75 : 1 })}>
                {r.kind === 'expense' ? (
                  <KindDisc category={m.byId.get(r.expense!.categoryId)} byId={m.byId} />
                ) : (
                  <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: fill('#E3EFE8'), alignItems: 'center', justifyContent: 'center' }}>
                    <ArrowDownLeft size={19} color={V2.greenInk} />
                  </View>
                )}
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Txt weight="medium" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{r.name}</Txt>
                    {r.tick === true && <Check size={15} strokeWidth={2.4} color={V2.greenInk} />}
                    {r.tick === false && <X size={15} strokeWidth={2.4} color={V2.over} />}
                  </View>
                  {!!r.sub && <Txt size={13} color={V2.muted} numberOfLines={1}>{r.sub}</Txt>}
                </View>
                <Txt weight="semibold" size={15} color={r.kind === 'income' ? V2.greenInk : V2.ink} style={num}>{`${r.kind === 'income' ? '+' : '−'}${formatCurrency(r.amount)}`}</Txt>
              </Pressable>
            ))}
          </View>
        ))
      )}
      {kind === 'income' && <Btn size="lg" title="Add income" onPress={() => router.push({ pathname: '/add', params: { kind: 'income' } })} />}
    </View>
  )
}

function Pill({ children }: { children: string }) {
  return (
    <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.14)', justifyContent: 'center' }}>
      <Txt weight="medium" size={13} color={V2.onGreen}>{children}</Txt>
    </View>
  )
}

function ThinSplit({ parts, label }: { parts: { value: number; color: string }[]; label: string }) {
  const shown = parts.filter((p) => p.value > 0)
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 3, height: 10 }}>
      {shown.length === 0 && <View style={{ flex: 1, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.2)' }} />}
      {shown.map((p, i) => (
        <View key={i} style={{ flexGrow: p.value, flexBasis: 0, minWidth: 6, borderRadius: 5, backgroundColor: p.color }} />
      ))}
    </View>
  )
}

function SplitLegend({ parts }: { parts: { label: string; value: number; color: string; ring?: boolean }[] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {parts.map((p) => (
        <View key={p.label} style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={[{ width: 8, height: 8, borderRadius: 4 }, p.ring ? { borderWidth: 1.5, borderColor: PALE } : { backgroundColor: p.color }]} />
            <Txt size={13} color={PALE} numberOfLines={1} style={{ flexShrink: 1 }}>{p.label}</Txt>
          </View>
          <Txt weight="semibold" size={15} color={V2.onGreen} style={num}>{formatCurrency(p.value)}</Txt>
        </View>
      ))}
    </View>
  )
}

function CardTop({ title, pill, total }: { title: string; pill: string; total: number }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Txt size={15} color={PALE}>{title}</Txt>
        <Pill>{pill}</Pill>
      </View>
      <BigAmount value={formatCurrency(total)} size={52} />
    </View>
  )
}

function IncomeCard({ month, incomes }: { month: Date; incomes: Income[] }) {
  const total = incomes.reduce((s, i) => s + i.amount, 0)
  const by = new Map<string, number>()
  for (const i of incomes) by.set(i.source, (by.get(i.source) ?? 0) + i.amount)
  const sorted = [...by.entries()].sort((a, b) => b[1] - a[1])
  const top: [string, number][] = sorted.length > 3 ? [...sorted.slice(0, 2), ['Others', sorted.slice(2).reduce((s, [, v]) => s + v, 0)]] : sorted
  const colors = ['#FFFFFF', '#F2C38B', '#8FD3B0']
  const parts = top.map(([label, value], k) => ({ label, value, color: colors[k] }))
  return (
    <DarkCard gap={16}>
      <CardTop title={`Received in ${format(month, 'MMMM')}`} pill={`${incomes.length} ${incomes.length === 1 ? 'payment' : 'payments'}`} total={total} />
      <ThinSplit parts={parts} label={parts.map((p) => `${p.label} ${pct(p.value, total)} percent`).join(', ') || 'No income yet'} />
      {parts.length > 0 && <SplitLegend parts={parts} />}
    </DarkCard>
  )
}

function ExpenseCard({ month, expenses, reimbursable }: { month: Date; expenses: Expense[]; reimbursable: Set<string> }) {
  const own = personalOnly(expenses, reimbursable)
  const total = own.reduce((s, e) => s + e.amount, 0)
  const yes = own.filter((e) => e.pleasesGod !== false).reduce((s, e) => s + e.amount, 0)
  const no = own.filter((e) => e.pleasesGod === false).reduce((s, e) => s + e.amount, 0)
  const back = expenses.filter((e) => reimbursable.has(e.categoryId)).reduce((s, e) => s + e.amount, 0)
  return (
    <DarkCard gap={16}>
      <CardTop title={`Spent in ${format(month, 'MMMM')}`} pill={`${own.length} ${own.length === 1 ? 'expense' : 'expenses'}`} total={total} />
      <ThinSplit parts={[{ value: yes, color: '#FFFFFF' }, { value: no, color: '#F2C38B' }]} label={`Necessary ${pct(yes, total)} percent, not necessary ${pct(no, total)} percent`} />
      <SplitLegend parts={[{ label: 'Necessary', value: yes, color: '#FFFFFF' }, { label: 'Not necessary', value: no, color: '#F2C38B' }, { label: 'Paid back', value: back, color: 'transparent', ring: true }]} />
    </DarkCard>
  )
}

/* ───────────────────────── Savings ───────────────────────── */

const KIND_TINT: Record<string, { tint: string; ink: string }> = {
  emergency: tones({ tint: '#E3EFE8', ink: '#317352' }),
  rd: tones({ tint: '#F5EEDD', ink: '#8A6414' }),
  fd: tones({ tint: '#E8EDFA', ink: '#4263B5' }),
  sip: tones({ tint: '#E9E6F7', ink: '#5E4FB0' }),
}

export function SavingsV2({ month }: { month: Date }) {
  const m = useMonth(month)
  const plans = useSavingsPlans()
  const accounts = usePaymentAccounts()
  const [editing, setEditing] = useState<SavingsPlan | 'new' | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const accountLabel = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a.label])), [accounts])
  const rows = useMemo(() => (plans ?? []).map((plan) => ({ plan, p: planProgress(plan, m.expenses, month) })), [plans, m.expenses, month])
  if (!plans) return null
  const where = (plan: SavingsPlan) => planWhere(plan, plan.accountId ? accountLabel.get(plan.accountId) : undefined)
  const total = rows.reduce((s, r) => s + r.p.saved, 0)
  const target = rows.reduce((s, r) => s + (r.plan.target ?? 0), 0)
  const thisMonth = rows.reduce((s, r) => s + r.p.thisMonth, 0)
  const planned = rows.reduce((s, r) => s + (r.plan.monthly ?? 0), 0)
  const unmapped = m.expenses.filter((e) => e.type === 'savings' && !e.savingsPlanId)
  const form = editing && <PlanForm key={editing === 'new' ? 'new' : editing.id} plan={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
  const open = rows.find((r) => r.plan.id === openId)

  if (open) {
    const { plan, p } = open
    const facts = [
      ['Where it is kept', where(plan) || 'Not set'],
      ['Saved this month', formatCurrency(p.thisMonth)],
      plan.monthly ? ['Planned a month', formatCurrency(plan.monthly)] : null,
      plan.interestRate != null ? ['Interest', `${plan.interestRate}% a year`] : null,
      plan.maturityDate ? ['Matures', format(parseISO(plan.maturityDate), 'd MMM yyyy')] : null,
      p.neededPerMonth ? ['Needed a month to reach it', formatCurrency(p.neededPerMonth)] : null,
      plan.opening > 0 ? ['Already saved at start', formatCurrency(plan.opening)] : null,
    ].filter(Boolean) as [string, string][]
    return (
      <View style={{ gap: 24 }}>
        <Pressable onPress={() => setOpenId(null)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 44, alignSelf: 'flex-start' }}>
          <ChevronLeft size={18} color={V2.ink} />
          <Txt weight="medium" size={15}>Savings</Txt>
        </Pressable>
        <DarkCard>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Txt size={15} color={PALE}>{kindMeta(plan.kind).label}</Txt>
            <Pressable onPress={() => setEditing(plan)} accessibilityRole="button" style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Pencil size={14} color={V2.onGreen} />
              <Txt weight="semibold" size={14} color={V2.onGreen}>Edit</Txt>
            </Pressable>
          </View>
          <Txt weight="semibold" size={22} color={V2.onGreen}>{plan.name}</Txt>
          <BigAmount value={formatCurrency(p.saved)} of={plan.target ? `of ${formatCurrency(plan.target)}` : undefined} size={42} />
          {p.pct !== null && <HeroBar value={p.pct} label={`${Math.round(p.pct)} percent of goal`} />}
          {p.pct !== null && (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Txt weight="semibold" size={15} color={V2.onGreen}>{Math.round(p.pct)}% there</Txt>
              <Txt size={15} color={PALE}>{formatCurrency(p.remaining ?? 0)} to go</Txt>
            </View>
          )}
        </DarkCard>
        <FactBox rows={facts} />
        {!!plan.notes && <Txt size={14} color={V2.muted}>{plan.notes}</Txt>}
        <View>
          <H2>{`${p.contributions.length} ${p.contributions.length === 1 ? 'deposit' : 'deposits'}`}</H2>
          {p.contributions.length === 0 ? (
            <Txt size={15} color={V2.muted} style={{ paddingVertical: 16 }}>Nothing saved here yet. When you add an expense as Savings, choose this plan.</Txt>
          ) : (
            p.contributions.map((e) => (
              <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 }}>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Txt weight="medium" size={15} numberOfLines={1}>{e.notes || 'Savings'}</Txt>
                  <Txt size={13} color={V2.muted}>{format(parseISO(e.date), 'd MMM yyyy')}</Txt>
                </View>
                <Txt weight="semibold" size={15} color={V2.greenInk} style={num}>+{formatCurrency(e.amount)}</Txt>
              </View>
            ))
          )}
        </View>
        {form}
      </View>
    )
  }

  return (
    <View style={{ gap: 28 }}>
      <DarkCard>
        <Txt size={15} color={PALE}>Total saved</Txt>
        <BigAmount value={formatCurrency(total)} of={target > 0 ? `of ${formatCurrency(target)}` : undefined} size={42} />
        {target > 0 && <HeroBar value={pct(total, target)} label={`${pct(total, target)} percent of goal`} />}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          {target > 0 && <Txt weight="semibold" size={15} color={V2.onGreen}>{pct(total, target)}% there</Txt>}
          <Txt size={15} color={PALE}>{planned > 0 ? `${formatCurrency(thisMonth)} of ${formatCurrency(planned)} this month` : `${formatCurrency(thisMonth)} this month`}</Txt>
        </View>
      </DarkCard>

      <View style={{ gap: 12 }}>
        <Head title="Savings plans" sub="FD, RD, SIP, emergency fund and more" action={<Btn title="New plan" onPress={() => setEditing('new')} />} />
        {rows.length === 0 && <Txt size={15} color={V2.muted} style={{ lineHeight: 21 }}>No plans yet. Add one for each place you save (an emergency fund, an RD, a mutual fund SIP…), then choose it when you add an expense as Savings.</Txt>}
        {rows.map(({ plan, p }) => {
          const tone = KIND_TINT[plan.kind] ?? KIND_TINT.emergency
          const sub = [plan.name === kindMeta(plan.kind).label ? null : kindMeta(plan.kind).label, where(plan)].filter(Boolean).join(', ') || kindMeta(plan.kind).label
          return (
            <Pressable key={plan.id} onPress={() => setOpenId(plan.id)} accessibilityRole="button" accessibilityLabel={plan.name} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
              <Tinted color={fill('#E1F0E7')} gap={10}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: tone.tint, alignItems: 'center', justifyContent: 'center' }}>
                    <KindIcon plan={plan} size={19} color={tone.ink} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                    <Txt weight="semibold" size={16} numberOfLines={1}>{plan.name}</Txt>
                    <Txt size={13} color={V2.muted}>{sub}</Txt>
                  </View>
                  <Txt weight="semibold" size={17} style={num}>{formatCurrency(p.saved)}</Txt>
                </View>
                {p.pct !== null && (
                  <>
                    <GoalBar height={10} value={p.pct} label={`${plan.name} ${Math.round(p.pct)} percent saved`} />
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                      <Txt size={13} color={V2.muted}>{Math.round(p.pct)}% of {formatCurrency(plan.target!)}</Txt>
                      <Txt size={13} color={V2.muted}>{formatCurrency(p.thisMonth)} this month</Txt>
                    </View>
                  </>
                )}
              </Tinted>
            </Pressable>
          )
        })}
      </View>
      {unmapped.length > 0 && <Txt size={13} color={V2.muted}>{`${unmapped.length} savings ${unmapped.length === 1 ? 'expense is' : 'expenses are'} not linked to a plan (${formatCurrency(unmapped.reduce((s, e) => s + e.amount, 0))}). Open Expenses, pick one and choose its plan.`}</Txt>}
      <Quote text={VERSES.wiseSaves.text} refName={VERSES.wiseSaves.ref} />
      {form}
    </View>
  )
}

/* ───────────────────────── Loans ───────────────────────── */

export function LoansV2() {
  const loans = useLoans()
  const [adding, setAdding] = useState(false)
  const rows = useMemo(() => (loans ?? []).map((loan) => ({ loan, stats: loanStats(loan) })), [loans])
  if (!loans) return null
  const open = rows.filter((r) => !r.loan.closed && r.loan.kind === 'borrowed').sort((a, b) => a.stats.outstanding - b.stats.outstanding)
  const rest = rows.filter((r) => !open.includes(r)).sort((a, b) => Number(a.loan.closed) - Number(b.loan.closed))
  const sorted = [...open, ...rest]
  const first = open[0]
  const owed = open.reduce((s, r) => s + r.stats.outstanding, 0)
  const principal = open.reduce((s, r) => s + r.loan.principal, 0)
  const repaid = principal > 0 ? pct(principal - owed, principal) : 0
  const monthly = open.reduce((s, r) => s + r.stats.emi, 0)
  const interestLeft = open.reduce((s, r) => s + (r.stats.remainingInterest ?? 0), 0)
  const clears = open.map((r) => r.stats.payoffDate).filter((d): d is string => !!d).sort().at(-1)
  const dearest = [...open].filter((r) => (r.loan.interestRate ?? 0) > 0).sort((a, b) => (b.loan.interestRate ?? 0) - (a.loan.interestRate ?? 0))[0]
  const tips = [
    first && first.stats.emi > 0
      ? `Pay the minimum on every loan, and put every spare rupee on ${first.loan.name}. When it is cleared, add its ${formatCurrency(Math.round(first.stats.emi))} a month to the next one. This is the snowball, and each win keeps you going.`
      : 'Pay the minimum on every loan and put every spare rupee on the smallest one. When it is cleared, roll its EMI into the next.',
    dearest && (dearest.loan.interestRate ?? 0) >= 15
      ? `${dearest.loan.name} costs you ${dearest.loan.interestRate}% a year, the most of all. If you can, pay a little extra there too, or close it early: a card EMI usually charges a small foreclosure fee, so ask the bank first.`
      : 'Ask each lender what it costs to close early. A small fee is often far less than the interest you save.',
    'Give the first part to God and keep to your plan; then send every bonus, refund, gift or one-off income straight to the loan before it gets spent.',
    'Do not take new EMIs or card balances while you are paying these off. Each new one pushes your debt-free day further away.',
    'Trim the “want” spending you do not miss (eating out, shopping) and add that amount to the loan each month. Even a small, steady extra shortens the loan by months.',
    'Keep a small emergency fund so a surprise bill does not push you back onto a card.',
  ]
  return (
    <View style={{ gap: 28 }}>
      <DarkCard>
        <Txt size={15} color={PALE}>Still owed</Txt>
        <BigAmount value={formatCurrency(Math.round(owed))} size={52} />
        {open.length > 0 && <HeroBar value={repaid} label={`${repaid} percent repaid`} />}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <Txt weight="semibold" size={15} color={V2.onGreen}>{open.length > 0 ? `${repaid}% repaid` : 'No debt. Praise God.'}</Txt>
          {!!clears && <Txt size={15} color={PALE}>Debt-free by {format(parseISO(clears), 'MMM yyyy')}</Txt>}
        </View>
      </DarkCard>

      <View style={{ gap: 16 }}>
        <Head title="Loans" sub={open.length > 1 ? 'Smallest balance first' : undefined} action={<Btn title="Add loan" onPress={() => setAdding(true)} />} />
        {sorted.length === 0 && <Txt size={15} color={V2.muted}>No loans tracked yet.</Txt>}
        {first && open.length > 1 && first.stats.emi > 0 && (
          <View style={{ backgroundColor: V2.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14 }}>
            <Txt weight="semibold" size={15}>{`Clear ${first.loan.name} first${first.stats.payoffDate ? `, by ${format(parseISO(first.stats.payoffDate), 'MMM yyyy')}` : ''}`}</Txt>
            <Txt size={14} color={V2.muted}>Then roll its {formatCurrency(Math.round(first.stats.emi))} EMI into the next loan.</Txt>
          </View>
        )}
        {sorted.map(({ loan, stats }) => {
          const paid = loan.principal > 0 ? Math.min(100, (stats.principalPaid / loan.principal) * 100) : 0
          const meta = loan.closed
            ? 'Closed'
            : loan.kind === 'lent'
              ? 'Owed to you'
              : [loan.emi ? `EMI ${formatCurrency(loan.emi)}` : null, loan.nextDueDate ? `due ${format(parseISO(loan.nextDueDate), 'd MMM')}` : null, stats.remainingEmis != null ? `${stats.remainingEmis} left` : null].filter(Boolean).join(', ')
          return (
            <Pressable key={loan.id} onPress={() => router.push({ pathname: '/loans/[id]', params: { id: loan.id } })} accessibilityRole="button" accessibilityLabel={loan.name} style={({ pressed }) => ({ backgroundColor: V2.card, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14, gap: 6, boxShadow: V2.shadow, opacity: loan.closed ? 0.6 : pressed ? 0.85 : 1 })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Txt weight="semibold" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{loan.name}</Txt>
                <Txt weight="semibold" size={16} style={num}>{formatCurrency(Math.round(stats.outstanding))}</Txt>
              </View>
              <GoalBar value={paid} label={`${loan.name}: ${Math.round(paid)} percent repaid`} />
              {!!meta && <Txt size={13} color={V2.muted}>{meta}</Txt>}
            </Pressable>
          )
        })}
      </View>

      {open.length > 0 && (
        <>
          <Tinted color={fill('#E6ECFB')} gap={12}>
            <H2>Becoming debt-free</H2>
            <Txt size={15} color={ink('#3A4741')} style={{ lineHeight: 22 }}>Scripture warns us about debt and calls us to pay what we owe. This is not about shame: it is about being free to give, serve and trust God with your whole income.</Txt>
            <Quote text={VERSES.oweNoOne.text} refName={VERSES.oweNoOne.ref} />
            <Quote text={VERSES.borrower.text} refName={VERSES.borrower.ref} />
          </Tinted>
          <FactBox rows={[['Still owed', formatCurrency(Math.round(owed))], ['EMIs each month', formatCurrency(Math.round(monthly))], ['Interest still to pay', formatCurrency(Math.round(interestLeft))], ['Debt-free by', clears ? format(parseISO(clears), 'MMM yyyy') : '—']]} />
          <View style={{ gap: 12 }}>
            <H2>Ways to close them sooner</H2>
            {tips.map((tip, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 16 }}>
                <Txt weight="semibold" size={15} style={{ width: 12 }}>{i + 1}</Txt>
                <Txt size={15} style={{ flex: 1, lineHeight: 22 }}>{tip}</Txt>
              </View>
            ))}
          </View>
        </>
      )}
      {adding && <LoanForm onClose={() => setAdding(false)} />}
    </View>
  )
}

/* ───────────────────────── Cards and accounts ───────────────────────── */

const CARD_BG = [
  '#275542',
  '#4F5D86',
  '#705384',
  '#845746',
]
const TONE: Record<string, { tint: string; ink: string }> = {
  credit_card: tones({ tint: '#E3EFE8', ink: '#317352' }),
  debit_card: tones({ tint: '#E3EFE8', ink: '#317352' }),
  bank_account: tones({ tint: '#E8EDFA', ink: '#4263B5' }),
}

export function CardsV2({ month }: { month: Date }) {
  const m = useMonth(month)
  const accounts = useAllPaymentAccounts()
  const [editing, setEditing] = useState<PaymentAccount | { type: PaymentAccount['type'] } | null>(null)
  const [card, setCard] = useState(0)
  const [cardW, setCardW] = useState(318)
  const monthExpenses = useMemo(() => m.expenses.filter((e) => isSameMonth(parseISO(e.date), month)), [m.expenses, month])
  const monthIncomes = useMemo(() => m.allIncomes.filter((i) => isSameMonth(parseISO(i.date), month)), [m.allIncomes, month])
  if (!accounts) return null
  const live = accounts.filter((a) => !a.archived)
  const spent = (id: string) => monthExpenses.filter((e) => e.accountId === id).reduce((s, e) => s + e.amount, 0)
  const received = (id: string) => monthIncomes.filter((i) => i.accountId === id).reduce((s, i) => s + i.amount, 0)
  const credit = live.filter((a) => a.type === 'credit_card')
  const debit = live.filter((a) => a.type === 'debit_card')
  const banks = live.filter((a) => a.type === 'bank_account')
  const unlinked = monthExpenses.filter((e) => !e.accountId).reduce((s, e) => s + e.amount, 0)
  const ending = (a: PaymentAccount) => (a.last4 ? `ending ${a.last4}` : a.bankName || undefined)
  const at = Math.min(card, Math.max(0, credit.length - 1))

  const row = (a: PaymentAccount) => {
    const Icon = ACCOUNT_ICONS[a.type]
    const tone = TONE[a.type] ?? TONE.credit_card
    const r = received(a.id)
    return (
      <Pressable key={a.id} onPress={() => setEditing(a)} accessibilityRole="button" accessibilityLabel={`Edit ${a.label}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, opacity: pressed ? 0.75 : 1 })}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: tone.tint, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={19} color={tone.ink} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Txt weight="medium" size={15} numberOfLines={1}>{a.label}</Txt>
          {!!ending(a) && <Txt size={13} color={V2.muted} numberOfLines={1}>{ending(a)}</Txt>}
        </View>
        <View style={{ alignItems: 'flex-end', gap: 1 }}>
          <Txt weight="semibold" size={15} style={num}>−{formatCurrency(spent(a.id))}</Txt>
          {r > 0 && <Txt weight="medium" size={13} color={V2.greenInk} style={num}>+{formatCurrency(r)}</Txt>}
        </View>
      </Pressable>
    )
  }
  const group = (title: string, list: PaymentAccount[]) =>
    list.length === 0 ? null : (
      <View style={{ gap: 2 }}>
        <Txt weight="medium" size={14} color={V2.muted}>{title}</Txt>
        {list.map(row)}
      </View>
    )

  return (
    <View style={{ gap: 28 }}>
      {credit.length > 0 && (
        <View style={{ gap: 14 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + 10}
            decelerationRate="fast"
            onLayout={(e) => setCardW(Math.min(318, e.nativeEvent.layout.width - 72))}
            onScroll={(e) => setCard(Math.round(e.nativeEvent.contentOffset.x / (cardW + 10)))}
            scrollEventThrottle={32}
            style={{ marginHorizontal: -20 }}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
            accessibilityLabel="Credit cards, swipe for the next"
          >
            {credit.map((a, k) => (
              <Pressable key={a.id} onPress={() => setEditing(a)} accessibilityRole="button" accessibilityLabel={`Edit ${a.label}`} style={{ width: cardW, height: 198, padding: 20, borderRadius: 22, backgroundColor: CARD_BG[k % CARD_BG.length], justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Txt size={14} color="#E6F2EB" numberOfLines={1}>{a.bankName || 'Credit card'}</Txt>
                    <Txt weight="semibold" size={18} color={V2.onGreen} numberOfLines={1}>{a.label}</Txt>
                  </View>
                  <CreditCard size={24} color={V2.onGreen} />
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
                  <View style={{ gap: 4 }}>
                    <Txt size={14} color="#E6F2EB">Spent this month</Txt>
                    <Txt weight="semibold" size={30} color={V2.onGreen} style={[{ letterSpacing: -1.2 }, num]}>{formatCurrency(spent(a.id))}</Txt>
                  </View>
                  {!!a.last4 && <Txt size={15} color="#E6F2EB">ending {a.last4}</Txt>}
                </View>
              </Pressable>
            ))}
          </ScrollView>
          {credit.length > 1 && (
            <View accessible accessibilityRole="image" accessibilityLabel={`Card ${at + 1} of ${credit.length}`} style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, height: 8 }}>
              {credit.map((a, k) => (
                <View key={a.id} style={{ width: k === at ? 20 : 8, height: 8, borderRadius: 4, backgroundColor: k === at ? V2.green : V2.dashed }} />
              ))}
            </View>
          )}
        </View>
      )}
      {live.length === 0 && <Txt size={15} color={V2.muted}>No cards or accounts yet.</Txt>}
      {group('Credit cards', credit)}
      {group('Debit cards', debit)}
      {group('Bank accounts', banks)}
      <View style={{ gap: 2 }}>
        <Txt weight="medium" size={14} color={V2.muted}>Not linked</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 }}>
          <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: fill('#F8EADB'), alignItems: 'center', justifyContent: 'center' }}>
            <Wallet size={19} color={ink('#9A5018')} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Txt weight="medium" size={15}>Cash & UPI</Txt>
            <Txt size={13} color={V2.muted}>No bank picked</Txt>
          </View>
          <Txt weight="semibold" size={15} style={num}>−{formatCurrency(unlinked)}</Txt>
        </View>
      </View>
      <Pressable onPress={() => setEditing({ type: 'credit_card' })} accessibilityRole="button" style={({ pressed }) => ({ height: 58, borderRadius: 22, borderWidth: 1, borderStyle: 'dashed', borderColor: V2.dashed, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed ? 0.75 : 1 })}>
        <Plus size={19} color={V2.ink} />
        <Txt weight="semibold" size={16}>Add card or account</Txt>
      </Pressable>
      {editing && <AccountForm key={'id' in editing ? editing.id : `new-${editing.type}`} initial={'id' in editing ? editing : undefined} defaultType={editing.type} onClose={() => setEditing(null)} />}
    </View>
  )
}
