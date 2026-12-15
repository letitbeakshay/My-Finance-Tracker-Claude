import { useMemo, useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { format, parseISO } from 'date-fns'
import { Check, HandHeart, Quote, Share2, X } from 'lucide-react-native'
import { reflectionRepo, settingsRepo } from '@shared/db/repository'
import { useLoans, useReflections } from '@shared/hooks/useLiveData'
import { categoryPath } from '@shared/lib/categoryTree'
import { formatCurrency } from '@shared/lib/currency'
import { personalOnly, reimbursableIds } from '@shared/lib/reimbursement'
import { BIBLE_VERSION, VERSES, verseOfTheDay } from '@shared/lib/scripture'
import { buildReport, debtSummary, monthPlan, type MonthPlan } from '@shared/lib/stewardship'
import type { AppSettings, Category, Expense, Reflection } from '@shared/types'
import { Button, Card, Txt, useIsWide } from '@/components/ui'
import { Empty, Input, Meter, errorText, shareText, toAmount } from '@/components/kit'
import { CardHead } from '@/components/section'
import { useMonth } from '@/lib/month'
import { FONT, useTheme } from '@/theme'

/** The full stewardship picture for one month, laid out as on the web. */
export function StewardshipSection({ month }: { month: Date }) {
  const wide = useIsWide()
  const m = useMonth(month)
  const loans = useLoans()
  const reflections = useReflections()
  const settings = m.settings
  const monthId = format(month, 'yyyy-MM')

  const own = useMemo(() => personalOnly(m.expenses, reimbursableIds(m.categories)), [m.expenses, m.categories])
  const plan = useMemo(() => (settings ? monthPlan(own, m.allIncomes, month, settings) : null), [own, m.allIncomes, month, settings])
  const debt = useMemo(() => debtSummary(loans ?? []), [loans])

  if (!plan || !settings) return <Card><Empty>Loading…</Empty></Card>

  const cards: ReactNode[] = [
    <FirstFruits key="ff" plan={plan} givingPercent={settings.givingPercent} />,
    <Split key="split" plan={plan} givingPercent={settings.givingPercent} savingPercent={settings.savingPercent} />,
    <Debt key="debt" summary={debt} />,
    <PlanCard key="plan" settings={settings} />,
    <Necessary key="nec" expenses={m.expenses.filter((e) => e.date.startsWith(monthId))} categories={m.categories} byId={m.byId} />,
  ]
  // Two columns on wide screens, filled left then right like the web's grid.
  const columns = wide ? [cards.filter((_, i) => i % 2 === 0), cards.filter((_, i) => i % 2 === 1)] : [cards]

  return (
    <View style={{ gap: 20 }}>
      <VerseCard />
      <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
        {columns.map((col, i) => (
          <View key={i} style={{ flex: 1, gap: 20 }}>{col}</View>
        ))}
      </View>
      <ReflectionCard key={monthId} monthId={monthId} report={(r) => buildReport(month, plan, debt.owed, r)} reflection={reflections?.find((r) => r.id === monthId)} />
    </View>
  )
}

function Italic({ children, style }: { children: ReactNode; style?: object }) {
  const t = useTheme()
  return <Txt size={12} color={t.tertiary} style={[{ fontStyle: 'italic', lineHeight: 18 }, style]}>{children}</Txt>
}

function VerseCard() {
  const t = useTheme()
  const verse = verseOfTheDay()
  return (
    <Card>
      <Quote size={18} color={t.giving} style={{ marginBottom: 10 }} />
      <Txt size={16} style={{ lineHeight: 26 }}>{verse.text}</Txt>
      <Txt weight="semibold" size={13} color={t.giving} style={{ marginTop: 10 }}>{verse.ref} · {BIBLE_VERSION}</Txt>
    </Card>
  )
}

/** "₹9,000 of ₹8,000": a bold amount with a lighter "of" part. */
function Amount({ value, rest }: { value: number; rest: string }) {
  const t = useTheme()
  return (
    <Txt weight="medium" size={28} style={{ fontFamily: FONT.mono, letterSpacing: -1.1 }}>
      {formatCurrency(value)}
      <Txt weight="medium" size={15} color={t.tertiary} style={{ letterSpacing: 0 }}> {rest}</Txt>
    </Txt>
  )
}

export function FirstFruits({ plan, givingPercent }: { plan: MonthPlan; givingPercent: number }) {
  const t = useTheme()
  const hasIncome = plan.income > 0
  const done = hasIncome && plan.givingRemaining <= 0
  const progress = plan.givingTarget > 0 ? Math.min(100, (plan.given / plan.givingTarget) * 100) : 0
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.givingSoft, alignItems: 'center', justifyContent: 'center' }}>
          <HandHeart size={20} color={t.giving} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt weight="bold" size={17}>First fruits</Txt>
          <Txt size={12} color={t.tertiary}>{givingPercent}% of what I receive, given first</Txt>
        </View>
      </View>
      {hasIncome ? (
        <>
          <Amount value={plan.given} rest={`of ${formatCurrency(plan.givingTarget)}`} />
          <View style={{ marginVertical: 12 }}><Meter pct={progress} color={t.giving} /></View>
          {done ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Check size={16} color={t.giving} />
              <Txt weight="medium" size={14} color={t.giving}>Given faithfully this month</Txt>
            </View>
          ) : (
            <Txt size={14} color={t.secondary}>{formatCurrency(plan.givingRemaining)} still to give this month</Txt>
          )}
        </>
      ) : (
        <Txt size={14} color={t.secondary} style={{ lineHeight: 21 }}>Record your income and your first fruits are set aside for God before anything else.</Txt>
      )}
      <Italic style={{ marginTop: 16 }}>“{VERSES.firstFruits.text}” — {VERSES.firstFruits.ref}</Italic>
    </Card>
  )
}

function Split({ plan, givingPercent, savingPercent }: { plan: MonthPlan; givingPercent: number; savingPercent: number }) {
  const t = useTheme()
  const rows = [
    { label: 'Give', amount: plan.given, pct: plan.givenPct, goal: givingPercent, color: t.giving },
    { label: 'Save', amount: plan.saved, pct: plan.savedPct, goal: savingPercent, color: t.savings },
    { label: 'Live', amount: plan.lived, pct: plan.livedPct, goal: Math.max(0, 100 - givingPercent - savingPercent), color: t.need },
  ]
  return (
    <Card>
      <CardHead title="Give, save, live" note="Give first, save second, live on the rest" style={{ marginBottom: 16 }} />
      {plan.income > 0 ? (
        <View style={{ gap: 16 }}>
          {rows.map((r) => (
            <View key={r.label}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Txt weight="medium" size={15}>{r.label}</Txt>
                <Txt weight="semibold" size={15} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(r.amount)}</Txt>
              </View>
              <View>
                <Meter pct={r.pct} color={r.color} track={t.scheme === 'dark' ? 'rgba(255,255,255,0.05)' : t.surface} />
                <View style={{ position: 'absolute', left: `${Math.min(100, r.goal)}%`, top: -4, width: 2, height: 16, borderRadius: 1, backgroundColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.6)' : 'rgba(24,32,26,0.55)' }} />
              </View>
              <Txt size={12} color={t.tertiary} style={{ marginTop: 6 }}>{r.pct}% of income · goal {r.goal}%</Txt>
            </View>
          ))}
        </View>
      ) : (
        <Txt size={14} color={t.secondary}>No income recorded for this month yet.</Txt>
      )}
    </Card>
  )
}

function Debt({ summary }: { summary: ReturnType<typeof debtSummary> }) {
  const t = useTheme()
  return (
    <Card>
      <CardHead title="Owe no one" note="Loans I have borrowed" style={{ marginBottom: 16 }} />
      {summary.owed <= 0 ? (
        <Txt weight="medium" size={15} color={t.positive}>No outstanding debt. Praise God.</Txt>
      ) : (
        <>
          <Amount value={summary.owed} rest="still owed" />
          <View style={{ marginTop: 12, marginBottom: 8 }}><Meter pct={summary.paidPct} color={t.primary} /></View>
          <Txt size={12} color={t.tertiary}>{summary.paidPct}% repaid · {summary.count} open {summary.count === 1 ? 'loan' : 'loans'}</Txt>
        </>
      )}
      <Italic style={{ marginTop: 16 }}>“{VERSES.oweNoOne.text}” — {VERSES.oweNoOne.ref}</Italic>
    </Card>
  )
}

function PlanCard({ settings }: { settings: AppSettings }) {
  const t = useTheme()
  const [editing, setEditing] = useState(false)
  const [giving, setGiving] = useState('')
  const [saving, setSaving] = useState('')
  const [pause, setPause] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const g = toAmount(giving)
  const s = toAmount(saving)
  const valid = g >= 0 && s >= 0 && g + s <= 100

  function startEditing() {
    setGiving(String(settings.givingPercent))
    setSaving(String(settings.savingPercent))
    setPause(String(settings.pauseThreshold))
    setError('')
    setEditing(true)
  }

  async function save() {
    if (!valid) return
    setBusy(true)
    try {
      await settingsRepo.updatePlan({ givingPercent: g, savingPercent: s, pauseThreshold: toAmount(pause || '0') || 0 })
      setEditing(false)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <Txt weight="bold" size={17}>My plan</Txt>
        {!editing && (
          <Pressable onPress={startEditing} accessibilityRole="button" accessibilityLabel="Change my plan" style={({ pressed }) => ({ height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: t.surface, justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
            <Txt weight="semibold" size={14} color={t.accentInk}>Edit</Txt>
          </Pressable>
        )}
      </View>
      <Txt size={12} color={t.tertiary} style={{ marginBottom: 16, lineHeight: 17 }}>10% is the traditional tithe. Set what you have purposed in your heart (2 Corinthians 9:7).</Txt>
      {editing ? (
        <View style={{ gap: 16 }}>
          <Input label="Give first (%)" hint="Tithe and offerings, of income received" value={giving} onChangeText={setGiving} money />
          <Input label="Save (%)" hint="Set aside for the future" value={saving} onChangeText={setSaving} money />
          <Input label="Pause before wants over" hint="Ask “have I counted the cost?” first. 0 turns it off" value={pause} onChangeText={setPause} money />
          {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
          {!valid && <Txt size={14} color={t.danger}>Giving and saving together can’t pass 100%.</Txt>}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button variant="secondary" title="Cancel" onPress={() => setEditing(false)} style={{ flex: 1 }} />
            <Button title="Save" onPress={save} disabled={!valid} loading={busy} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Row label="Give first" value={`${settings.givingPercent}%`} />
          <Row label="Save" value={`${settings.savingPercent}%`} />
          <Row label="Pause before wants over" value={settings.pauseThreshold > 0 ? formatCurrency(settings.pauseThreshold) : 'Off'} />
        </View>
      )}
    </Card>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Txt size={14} color={t.secondary}>{label}</Txt>
      <Txt weight="medium" size={14} style={{ fontVariant: ['tabular-nums'] }}>{value}</Txt>
    </View>
  )
}

function Necessary({ expenses, byId }: { expenses: Expense[]; categories: Category[]; byId: Map<string, Category> }) {
  const t = useTheme()
  const sum = (l: Expense[]) => l.reduce((s, e) => s + e.amount, 0)
  const yes = sum(expenses.filter((e) => e.pleasesGod === true))
  const noList = expenses.filter((e) => e.pleasesGod === false)
  const no = sum(noList)
  const open = sum(expenses.filter((e) => e.pleasesGod === undefined))
  const answered = yes + no
  const total = answered + open
  const pct = answered > 0 ? Math.round((yes / answered) * 100) : 0
  return (
    <Card>
      <CardHead title="Necessary spending" note="What you said about each expense this month" style={{ marginBottom: 16 }} />
      {total === 0 ? (
        <Txt size={14} color={t.secondary}>No expenses this month yet.</Txt>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <Txt weight="medium" size={28} style={{ fontFamily: FONT.mono, letterSpacing: -1.1 }}>{answered > 0 ? `${pct}%` : '—'}</Txt>
            <Txt size={14} color={t.secondary}>of answered spending was necessary</Txt>
          </View>
          <View style={{ height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row', backgroundColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.05)' : t.surface, marginBottom: 12 }}>
            <View style={{ width: `${(yes / total) * 100}%`, backgroundColor: t.positive }} />
            <View style={{ width: `${(no / total) * 100}%`, backgroundColor: t.danger }} />
          </View>
          <View style={{ gap: 6 }}>
            <Line icon={<Check size={15} strokeWidth={2.6} color={t.positive} />} label="Necessary" value={yes} color={t.positive} />
            <Line icon={<X size={15} strokeWidth={2.6} color={t.danger} />} label="Not necessary" value={no} color={t.danger} />
            {open > 0 && <Line label="Not answered (older expenses)" value={open} color={t.tertiary} />}
          </View>
          {noList.length > 0 && (
            <View style={{ marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderColor: t.border }}>
              <Txt weight="semibold" size={12} color={t.secondary} style={{ marginBottom: 10 }}>To reflect on</Txt>
              <View style={{ gap: 10 }}>
                {[...noList].sort((a, b) => b.amount - a.amount).slice(0, 5).map((e) => (
                  <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Txt size={14} numberOfLines={1}>{categoryPath(byId.get(e.categoryId), byId)}</Txt>
                      <Txt size={12} color={t.tertiary} numberOfLines={1}>{format(parseISO(e.date), 'd MMM')}{e.notes ? ` · ${e.notes}` : ''}</Txt>
                    </View>
                    <Txt weight="semibold" size={14} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(e.amount)}</Txt>
                  </View>
                ))}
              </View>
            </View>
          )}
        </>
      )}
      <Italic style={{ marginTop: 16 }}>“{VERSES.glory.text}” — {VERSES.glory.ref}</Italic>
    </Card>
  )
}

function Line({ icon, label, value, color }: { icon?: ReactNode; label: string; value: number; color: string }) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {icon}
        <Txt weight={icon ? 'medium' : 'regular'} size={13} color={color}>{label}</Txt>
      </View>
      <Txt size={13} color={icon ? t.text : t.tertiary} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(value)}</Txt>
    </View>
  )
}

const PROMPTS = [
  { key: 'gratitude', label: 'What am I grateful to God for this month?' },
  { key: 'improve', label: 'Where did I spend unwisely, and what will I change?' },
  { key: 'commitment', label: 'My commitment before the Lord for next month' },
] as const

function ReflectionCard({ monthId, report, reflection }: { monthId: string; report: (r: Pick<Reflection, 'gratitude' | 'improve' | 'commitment'>) => string; reflection?: Reflection }) {
  const t = useTheme()
  const [values, setValues] = useState({ gratitude: reflection?.gratitude ?? '', improve: reflection?.improve ?? '', commitment: reflection?.commitment ?? '' })
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  async function save() {
    setStatus('saving')
    try {
      await reflectionRepo.save({ id: monthId, ...values })
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  return (
    <Card>
      <Txt weight="bold" size={17}>Monthly accountability</Txt>
      <Italic style={{ marginBottom: 20 }}>“{VERSES.faithful.text}” — {VERSES.faithful.ref}</Italic>
      <View style={{ gap: 16, marginBottom: 20 }}>
        {PROMPTS.map((p) => (
          <View key={p.key} style={{ gap: 6 }}>
            <Txt weight="medium" size={14}>{p.label}</Txt>
            <Input
              value={values[p.key]}
              multiline
              onChangeText={(v) => {
                setValues({ ...values, [p.key]: v })
                setStatus('idle')
              }}
            />
          </View>
        ))}
      </View>
      {status === 'error' && <Txt size={14} color={t.danger} style={{ marginBottom: 12 }}>Could not save. Please check your connection and try again.</Txt>}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button variant="secondary" title="Share report" onPress={() => shareText(report(values), `Stewardship report — ${format(parseISO(`${monthId}-01`), 'MMMM yyyy')}`)} icon={<Share2 size={18} color={t.text} />} style={{ flex: 1 }} />
        <Button title={status === 'saved' ? 'Saved' : 'Save'} onPress={save} loading={status === 'saving'} style={{ flex: 1 }} />
      </View>
    </Card>
  )
}
