import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { format, parseISO } from 'date-fns'
import { ChevronRight, Pencil, PiggyBank, Plus } from 'lucide-react-native'
import { savingsPlanRepo } from '@shared/db/repository'
import { usePaymentAccounts, useSavingsPlans } from '@shared/hooks/useLiveData'
import { formatCurrency } from '@shared/lib/currency'
import { resolveIcon } from '@shared/lib/emojiIcons'
import { SAVINGS_KINDS, kindMeta, planProgress, planWhere } from '@shared/lib/savings'
import { VERSES } from '@shared/lib/scripture'
import type { SavingsKind, SavingsPlan } from '@shared/types'
import { Button, Card, Txt } from '@/components/ui'
import { Choice, ChoiceRow, Empty, Input, Meter, Sheet, confirm, errorText, fromAmount, toAmount } from '@/components/kit'
import { Money } from '@/components/home'
import { BackLink, CardHead, Hero, HeroStats, SmallButton } from '@/components/section'
import { useMonth } from '@/lib/month'
import { useTheme } from '@/theme'

function KindIcon({ plan, size, color }: { plan: SavingsPlan; size: number; color: string }) {
  const Icon = resolveIcon(kindMeta(plan.kind).icon) as unknown as typeof PiggyBank
  return <Icon size={size} color={color} strokeWidth={1.8} />
}

/** Savings, as on the web: the total, each plan with its progress, and a plan's deposits when you open it. */
export function SavingsSection({ month }: { month: Date }) {
  const t = useTheme()
  const m = useMonth(month)
  const plans = useSavingsPlans()
  const accounts = usePaymentAccounts()
  const [editing, setEditing] = useState<SavingsPlan | 'new' | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const accountLabel = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a.label])), [accounts])
  const rows = useMemo(() => (plans ?? []).map((plan) => ({ plan, p: planProgress(plan, m.expenses, month) })), [plans, m.expenses, month])
  if (!plans) return <Card><Empty>Loading…</Empty></Card>

  const where = (plan: SavingsPlan) => planWhere(plan, plan.accountId ? accountLabel.get(plan.accountId) : undefined)
  const form = editing && <PlanForm key={editing === 'new' ? 'new' : editing.id} plan={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
  const open = rows.find((r) => r.plan.id === openId)

  if (open) {
    const { plan, p } = open
    const facts = [
      { label: 'Where it is kept', value: where(plan) || 'Not set' },
      { label: 'Saved this month', value: formatCurrency(p.thisMonth) },
      plan.monthly ? { label: 'Planned a month', value: formatCurrency(plan.monthly) } : null,
      plan.interestRate != null ? { label: 'Interest', value: `${plan.interestRate}% a year` } : null,
      plan.maturityDate ? { label: 'Matures', value: format(parseISO(plan.maturityDate), 'd MMM yyyy') } : null,
      p.neededPerMonth ? { label: 'Needed a month to reach it', value: formatCurrency(p.neededPerMonth) } : null,
      plan.opening > 0 ? { label: 'Already saved at start', value: formatCurrency(plan.opening) } : null,
    ].filter((x): x is { label: string; value: string } => !!x)
    return (
      <View>
        <BackLink label="Savings" onPress={() => setOpenId(null)} />
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <KindIcon plan={plan} size={13} color={t.tertiary} />
            <Txt weight="semibold" size={12} color={t.tertiary}>{kindMeta(plan.kind).label}</Txt>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <Txt weight="bold" size={22} style={{ flex: 1, marginTop: 2 }}>{plan.name}</Txt>
            <SmallButton label="Edit" onPress={() => setEditing(plan)} icon={<Pencil size={14} color={t.text} />} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', marginTop: 12 }}>
            <Money value={p.saved} size={34} decimals={false} />
            {plan.target ? <Txt weight="medium" size={16} color={t.tertiary}> of {formatCurrency(plan.target)}</Txt> : null}
          </View>
          {p.pct !== null && (
            <>
              <View style={{ marginTop: 16 }}><Meter pct={p.pct} color={t.savings} height={10} /></View>
              <Txt size={12} color={t.tertiary} style={{ marginTop: 6 }}>{Math.round(p.pct)}% there · {formatCurrency(p.remaining ?? 0)} to go</Txt>
            </>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20 }}>
            {facts.map((f) => (
              <View key={f.label} style={{ width: '48%', flexGrow: 1, borderRadius: 12, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, paddingHorizontal: 12, paddingVertical: 10 }}>
                <Txt weight="medium" size={11} color={t.tertiary}>{f.label}</Txt>
                <Txt weight="semibold" size={15} style={{ marginTop: 2 }}>{f.value}</Txt>
              </View>
            ))}
          </View>
          {plan.notes ? <Txt size={13} color={t.secondary} style={{ marginTop: 16 }}>{plan.notes}</Txt> : null}
        </Card>
        <Card padded={false} style={{ marginTop: 20 }}>
          <Txt weight="semibold" size={12} color={t.secondary} style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
            {p.contributions.length} {p.contributions.length === 1 ? 'deposit' : 'deposits'}
          </Txt>
          {p.contributions.length === 0 ? (
            <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 40, paddingHorizontal: 20 }}>Nothing saved here yet. When you add an expense as Savings, choose this plan.</Txt>
          ) : (
            p.contributions.map((e, i) => (
              <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderColor: t.border }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt weight="medium" size={15} numberOfLines={1}>{e.notes || 'Savings'}</Txt>
                  <Txt size={12} color={t.tertiary}>{format(parseISO(e.date), 'd MMM yyyy')}</Txt>
                </View>
                <Txt weight="bold" size={15} color={t.positive}>+{formatCurrency(e.amount)}</Txt>
              </View>
            ))
          )}
        </Card>
        {form}
      </View>
    )
  }

  const total = rows.reduce((s, r) => s + r.p.saved, 0)
  const targetTotal = rows.reduce((s, r) => s + (r.plan.target ?? 0), 0)
  const monthTotal = rows.reduce((s, r) => s + r.p.thisMonth, 0)
  const plannedMonthly = rows.reduce((s, r) => s + (r.plan.monthly ?? 0), 0)
  const unmapped = m.expenses.filter((e) => e.type === 'savings' && !e.savingsPlanId)

  return (
    <View style={{ gap: 20 }}>
      <Hero label="Total saved" value={total} of={targetTotal > 0 ? `of ${formatCurrency(targetTotal)}` : undefined} pill={targetTotal > 0 ? `${Math.round((total / targetTotal) * 100)}% there` : undefined}>
        {targetTotal > 0 && <View style={{ marginTop: 20 }}><Meter pct={(total / targetTotal) * 100} color="#ffffff" track="rgba(255,255,255,0.3)" height={12} /></View>}
        <HeroStats items={[{ label: 'Saved this month', value: formatCurrency(monthTotal) }, { label: 'Planned a month', value: plannedMonthly ? formatCurrency(plannedMonthly) : '—' }]} />
        <Txt size={12} color="rgba(255,255,255,0.8)" style={{ marginTop: 20, fontStyle: 'italic', lineHeight: 19 }}>“{VERSES.wiseSaves.text}” — {VERSES.wiseSaves.ref}</Txt>
      </Hero>

      <Card padded={false}>
        <CardHead style={{ padding: 20, paddingBottom: 12 }} title="Savings plans" note="FD, RD, SIP, emergency fund and more" action={<SmallButton primary label="New plan" onPress={() => setEditing('new')} icon={<Plus size={16} strokeWidth={2.6} color={t.onPrimary} />} />} />
        {rows.length === 0 ? (
          <Txt size={14} color={t.secondary} style={{ paddingHorizontal: 20, paddingBottom: 32, lineHeight: 21 }}>No plans yet. Add one for each place you save (an emergency fund, an RD, a mutual fund SIP…), then choose it when you add an expense as Savings.</Txt>
        ) : (
          rows.map(({ plan, p }, i) => (
            <Pressable key={plan.id} onPress={() => setOpenId(plan.id)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: i ? 1 : 0, borderColor: t.border, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
                <KindIcon plan={plan} size={20} color={t.secondary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, minWidth: 0 }}>
                    <Txt weight="medium" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{plan.name}</Txt>
                    <ChevronRight size={15} color={t.tertiary} />
                  </View>
                  <Txt weight="bold" size={16} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(p.saved)}</Txt>
                </View>
                <Txt size={12} color={t.tertiary} numberOfLines={1}>{[kindMeta(plan.kind).label, where(plan)].filter(Boolean).join(' · ')}</Txt>
                {p.pct !== null && (
                  <View style={{ marginTop: 8 }}>
                    <Meter pct={p.pct} color={t.savings} height={10} />
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                      <Txt size={12} color={t.tertiary}>{Math.round(p.pct)}% of {formatCurrency(plan.target!)}</Txt>
                      <Txt size={12} color={t.tertiary}>{formatCurrency(p.thisMonth)} this month</Txt>
                    </View>
                  </View>
                )}
              </View>
            </Pressable>
          ))
        )}
      </Card>

      {unmapped.length > 0 && (
        <Txt size={12} color={t.tertiary} style={{ paddingHorizontal: 4 }}>
          {unmapped.length} savings {unmapped.length === 1 ? 'expense is' : 'expenses are'} not linked to a plan ({formatCurrency(unmapped.reduce((s, e) => s + e.amount, 0))}). Open Expenses, pick one and choose its plan.
        </Txt>
      )}
      {form}
    </View>
  )
}

function PlanForm({ plan, onClose }: { plan?: SavingsPlan; onClose: () => void }) {
  const t = useTheme()
  const accounts = usePaymentAccounts()
  const [name, setName] = useState(plan?.name ?? '')
  const [kind, setKind] = useState<SavingsKind>(plan?.kind ?? 'fd')
  const [institution, setInstitution] = useState(plan?.institution ?? '')
  const [accountId, setAccountId] = useState(plan?.accountId)
  const [target, setTarget] = useState(fromAmount(plan?.target))
  const [monthly, setMonthly] = useState(fromAmount(plan?.monthly))
  const [opening, setOpening] = useState(fromAmount(plan?.opening || undefined))
  const [rate, setRate] = useState(fromAmount(plan?.interestRate))
  const [maturity, setMaturity] = useState(plan?.maturityDate ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const banks = (accounts ?? []).filter((a) => a.type === 'bank_account')

  async function save() {
    if (!name.trim()) return setError('Give it a name, like “SBI FD” or “Emergency fund”.')
    if (maturity && !/^\d{4}-\d{2}-\d{2}$/.test(maturity)) return setError('Write the maturity date as year-month-day, like 2027-03-31.')
    const values = {
      name: name.trim(),
      kind,
      institution: institution.trim() || undefined,
      accountId,
      target: toAmount(target) > 0 ? toAmount(target) : undefined,
      monthly: toAmount(monthly) > 0 ? toAmount(monthly) : undefined,
      opening: toAmount(opening) > 0 ? toAmount(opening) : 0,
      interestRate: toAmount(rate) > 0 ? toAmount(rate) : undefined,
      maturityDate: maturity || undefined,
      startDate: plan?.startDate,
      notes: plan?.notes,
    }
    setBusy(true)
    try {
      if (plan) await savingsPlanRepo.update(plan, values)
      else await savingsPlanRepo.add(values)
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  async function setClosed(closed: boolean) {
    if (!plan) return
    setBusy(true)
    try {
      await savingsPlanRepo.update(plan, { closed })
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  async function remove() {
    if (!plan) return
    if (!(await confirm(`Delete ${plan.name}?`, 'Your savings expenses stay; they just stop pointing at this plan.'))) return
    setBusy(true)
    try {
      await savingsPlanRepo.remove(plan.id)
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={plan ? `Change ${plan.name}` : 'New savings plan'}>
      <Input label="Name" value={name} onChangeText={setName} placeholder="e.g. SBI FD" autoFocus={!plan} />
      <View>
        <Txt size={13} color={t.secondary} style={{ marginBottom: 10 }}>Kind</Txt>
        <ChoiceRow>
          {SAVINGS_KINDS.map((k) => (
            <Choice key={k.value} label={k.label} active={kind === k.value} onPress={() => setKind(k.value)} />
          ))}
        </ChoiceRow>
      </View>
      {banks.length > 0 && (
        <View>
          <Txt size={13} color={t.secondary} style={{ marginBottom: 10 }}>Linked bank account (optional)</Txt>
          <ChoiceRow>
            {banks.map((a) => (
              <Choice key={a.id} label={a.label} active={accountId === a.id} onPress={() => setAccountId(accountId === a.id ? undefined : a.id)} />
            ))}
          </ChoiceRow>
        </View>
      )}
      {!accountId && <Input label="Where it is kept (optional)" value={institution} onChangeText={setInstitution} placeholder="Bank, post office, fund house…" />}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Input label="Target" value={target} onChangeText={setTarget} money placeholder="Optional" /></View>
        <View style={{ flex: 1 }}><Input label="Each month" value={monthly} onChangeText={setMonthly} money placeholder="Optional" /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Input label="Already saved" value={opening} onChangeText={setOpening} money placeholder="0" /></View>
        <View style={{ flex: 1 }}><Input label="Interest (% a year)" value={rate} onChangeText={setRate} money placeholder="Optional" /></View>
      </View>
      <Input label="Matures on (optional)" value={maturity} onChangeText={setMaturity} placeholder="2027-03-31" />
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <Button variant="gradient" title={plan ? 'Save changes' : 'Add plan'} onPress={save} loading={busy} />
      {plan && <Button variant="secondary" title={plan.closed ? 'Open it again' : 'Close this plan (matured or stopped)'} onPress={() => setClosed(!plan.closed)} />}
      {plan && <Button variant="danger" title="Delete plan" onPress={remove} />}
    </Sheet>
  )
}
