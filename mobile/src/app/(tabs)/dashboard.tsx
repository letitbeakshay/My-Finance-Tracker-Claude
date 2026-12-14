import { useMemo, useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { addMonths, differenceInCalendarDays, format, isSameMonth, parseISO, setDate, startOfDay, subDays } from 'date-fns'
import {
  ArrowDownLeft, ArrowUpRight, ChevronRight, CreditCard, Eye, EyeOff, FileUp, Info, Landmark,
  Plus, Share2, TrendingDown, TrendingUp, WalletCards,
} from 'lucide-react-native'
import { useLoans, usePaymentAccounts } from '@shared/hooks/useLiveData'
import { parentMap, topLevelId } from '@shared/lib/categoryTree'
import { formatCurrency, formatCurrencyCompact } from '@shared/lib/currency'
import { loanStats } from '@shared/lib/loanMath'
import { pendingReimbursements, personalOnly, reimbursableIds } from '@shared/lib/reimbursement'
import { monthPlan } from '@shared/lib/stewardship'
import type { TrendPoint } from '@shared/lib/trend'
import type { Expense, Loan, PaymentAccount } from '@shared/types'
import { Card, GradientCircle, HeroFill, IconChip, Screen, Txt, useIsWide } from '@/components/ui'
import { BudgetSummaryCard, CategoryTiles, FirstFruitsCard, LinkAction, Money, type Tile } from '@/components/home'
import { Meter } from '@/components/kit'
import { Bars } from '@/components/charts'
import { TransactionRow, type Txn } from '@/components/rows'
import { DashHeader, SectionNav, isSection, openSection, type Section } from '@/components/section'
import { BudgetsSection } from '@/components/sections/Budgets'
import { StewardshipSection } from '@/components/sections/Stewardship'
import { ReimbursementsSection } from '@/components/sections/Reimbursements'
import { TransactionsSection } from '@/components/sections/Transactions'
import { SavingsSection } from '@/components/sections/Savings'
import { LoansPanel } from '@/components/sections/Loans'
import { AccountsPanel } from '@/components/sections/Accounts'
import { LoanForm } from '@/components/LoanForm'
import { useAuth } from '@/lib/auth'
import { useMonth } from '@/lib/month'
import { useTheme } from '@/theme'

const pctChange = (points: TrendPoint[]) => {
  const cur = points.at(-1)?.value ?? 0
  const prev = points.at(-2)?.value ?? 0
  return prev > 0 ? ((cur - prev) / prev) * 100 : null
}

/** Dashboard: the same overview as the web app's, from the headline number to cards and accounts. */
export default function DashboardScreen() {
  const t = useTheme()
  const wide = useIsWide()
  const { name } = useAuth()
  const params = useLocalSearchParams<{ section?: string; add?: string }>()
  const [month, setMonth] = useState(() => new Date())
  const [section, setSection] = useState<Section>(isSection(params.section) ? params.section : 'overview')
  const [addingLoan, setAddingLoan] = useState(params.add === '1')
  // Links from elsewhere (Home's Budgets button, "View all") open the Dashboard on a section.
  const [seen, setSeen] = useState(params.section)
  if (params.section !== seen) {
    setSeen(params.section)
    if (isSection(params.section)) setSection(params.section)
  }
  const goTo = (next: Section) => {
    // Future months are only for planning budgets; everywhere else go back to this month.
    if (next !== 'budgets') setMonth((d) => (d > new Date() ? new Date() : d))
    setSection(next)
  }
  const m = useMonth(month)
  const loans = useLoans()
  const accounts = usePaymentAccounts()

  const own = useMemo(() => personalOnly(m.expenses, reimbursableIds(m.categories)), [m.expenses, m.categories])
  const plan = m.settings ? monthPlan(own, m.allIncomes, month, m.settings) : null
  const cardSpend = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of m.expenses) if (e.accountId && isSameMonth(parseISO(e.date), month)) map.set(e.accountId, (map.get(e.accountId) ?? 0) + e.amount)
    return map
  }, [m.expenses, month])
  const tiles: Tile[] = useMemo(() => {
    const parents = parentMap(m.categories)
    const merged = new Map<string, number>()
    for (const e of m.monthExpenses) merged.set(topLevelId(e.categoryId, parents), (merged.get(topLevelId(e.categoryId, parents)) ?? 0) + e.amount)
    return [...merged.entries()].map(([id, amount]) => ({ category: m.byId.get(id)!, amount })).filter((x) => x.category).sort((a, b) => b.amount - a.amount)
  }, [m.monthExpenses, m.categories, m.byId])
  const recent: Txn[] = useMemo(
    () =>
      [...m.monthExpenses.map((row) => ({ kind: 'expense' as const, row })), ...m.monthIncomes.map((row) => ({ kind: 'income' as const, row }))]
        .sort((a, b) => b.row.date.localeCompare(a.row.date) || b.row.createdAt - a.row.createdAt)
        .slice(0, 6),
    [m.monthExpenses, m.monthIncomes],
  )
  const row = (children: ReactNode, gap = 16) => <View style={{ flexDirection: wide ? 'row' : 'column', gap, alignItems: 'stretch' }}>{children}</View>

  const counts = {
    income: m.monthIncomes.length,
    expenses: m.expenses.filter((e) => isSameMonth(parseISO(e.date), month)).length,
    loans: (loans ?? []).filter((l) => !l.closed).length,
    reimbursements: pendingReimbursements(m.expenses, reimbursableIds(m.categories)).length,
  }
  const body =
    section === 'budgets' ? <BudgetsSection month={month} />
    : section === 'stewardship' ? <StewardshipSection month={month} />
    : section === 'reimbursements' ? <ReimbursementsSection expenses={m.expenses} categories={m.categories} />
    : section === 'transactions' ? <TransactionsSection key="all" month={month} title="Transactions" />
    : section === 'income' ? <TransactionsSection key="income" month={month} title="Income" fixed="income" />
    : section === 'expenses' ? <TransactionsSection key="expenses" month={month} title="Expenses" fixed="expense" />
    : section === 'savings' ? <SavingsSection month={month} />
    : section === 'loans' ? <LoansPanel loans={loans ?? []} showDebtFree />
    : section === 'accounts' ? <AccountsPanel month={month} expenses={m.expenses} incomes={m.allIncomes} />
    : null

  return (
    <Screen maxWidth={1240}>
      <DashHeader section={section} month={month} onMonth={setMonth} name={name} onAddLoan={() => setAddingLoan(true)} />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 24 : 0, alignItems: wide ? 'flex-start' : 'stretch' }}>
        <SectionNav value={section} onChange={goTo} counts={counts} />
        <View style={{ flex: wide ? 1 : undefined, alignSelf: 'stretch', minWidth: 0 }}>
      {body ?? (
      <View style={{ gap: 16 }}>
        {row(
          <>
            <View style={{ flex: wide ? 5 : undefined }}><BalanceCard income={m.income} spent={m.spent} onAddLoan={() => setAddingLoan(true)} /></View>
            <View style={{ flex: wide ? 3 : undefined, flexDirection: wide ? 'column' : 'row', gap: 16 }}>
              <StatCard label="Income" value={m.income} pct={pctChange(m.incomeTrend)} goodWhenUp tone="income" />
              <StatCard label="Expenses" value={m.spent} pct={pctChange(m.expenseTrend)} goodWhenUp={false} tone="expense" />
            </View>
            <View style={{ flex: wide ? 4 : undefined }}><Upcoming loans={loans ?? []} accounts={accounts ?? []} cardSpend={cardSpend} /></View>
          </>,
        )}
        {row(
          <>
            <View style={{ flex: wide ? 8 : undefined }}><Activity expenses={own} month={month} expenseTrend={m.expenseTrend} incomeTrend={m.incomeTrend} /></View>
            <View style={{ flex: wide ? 4 : undefined }}><CardVisual accounts={accounts ?? []} cardSpend={cardSpend} /></View>
          </>,
        )}
        {row(
          <>
            <View style={{ flex: wide ? 7 : undefined }}>
              <Card style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Txt weight="semibold" size={16}>Recent transactions</Txt>
                  {recent.length > 0 && <LinkAction label="View all" onPress={() => goTo('transactions')} />}
                </View>
                {recent.length === 0 ? (
                  <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 24 }}>Nothing recorded this month yet.</Txt>
                ) : (
                  recent.map((txn) => (
                    <TransactionRow key={`${txn.kind}-${txn.row.id}`} txn={txn} byId={m.byId} onPress={() => router.push({ pathname: '/add', params: txn.kind === 'income' ? { incomeId: txn.row.id } : { id: txn.row.id } })} />
                  ))
                )}
              </Card>
            </View>
            <View style={{ flex: wide ? 5 : undefined, gap: 16 }}>
              {plan && m.settings && <FirstFruitsCard plan={plan} givingPercent={m.settings.givingPercent} />}
              <BudgetSummaryCard expenses={m.expenses} categories={m.categories} byId={m.byId} month={month} limit={0} />
            </View>
          </>,
        )}
        <View style={{ marginTop: 8 }}>
          <CategoryTiles tiles={tiles} limit={8} onViewAll={() => goTo('budgets')} />
        </View>
        {row(
          <>
            <View style={{ flex: wide ? 1 : undefined }}><LoansPanel loans={loans ?? []} limit={4} onViewAll={() => goTo('loans')} /></View>
            <View style={{ flex: wide ? 1 : undefined }}><AccountsPanel month={month} expenses={m.expenses} incomes={m.allIncomes} /></View>
          </>,
        )}
      </View>
      )}
        </View>
      </View>
      {addingLoan && <LoanForm onClose={() => setAddingLoan(false)} />}
    </Screen>
  )
}

/* ------------------------------------------------------------------ Headline */

function BalanceCard({ income, spent, onAddLoan }: { income: number; spent: number; onAddLoan: () => void }) {
  const t = useTheme()
  const [hidden, setHidden] = useState(false)
  const left = income - spent
  const actions: { label: string; icon: typeof Plus; onPress: () => void; primary?: boolean }[] = [
    { label: 'Expense', icon: Plus, onPress: () => router.push('/add'), primary: true },
    { label: 'Income', icon: ArrowDownLeft, onPress: () => router.push({ pathname: '/add', params: { kind: 'income' } }) },
    { label: 'Loan', icon: Landmark, onPress: onAddLoan },
    { label: 'Import', icon: FileUp, onPress: () => router.push('/import') },
    { label: 'Report', icon: Share2, onPress: () => router.push('/report') },
  ]
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <IconChip label="Spent this month" size={36}><WalletCards size={16} color={t.text} strokeWidth={1.6} /></IconChip>
          <Txt size={14} color={t.secondary}>Spent this month</Txt>
        </View>
        <Pressable onPress={() => openSection('transactions')} accessibilityRole="button" accessibilityLabel="See this month's transactions" style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
          <ArrowUpRight size={16} color={t.onPrimary} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18 }}>
        {hidden ? <Txt weight="medium" size={44} style={{ letterSpacing: 2 }}>••••••</Txt> : <Money value={spent} size={44} style={{ flexShrink: 1 }} />}
        <Pressable onPress={() => setHidden((h) => !h)} accessibilityRole="button" accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'} hitSlop={8}>
          {hidden ? <EyeOff size={17} color={t.tertiary} strokeWidth={1.6} /> : <Eye size={17} color={t.tertiary} strokeWidth={1.6} />}
        </Pressable>
      </View>
      <Pressable onPress={() => openSection('budgets')} accessibilityRole="button" style={{ marginTop: 14, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: t.border, paddingLeft: 10, paddingRight: 8, paddingVertical: 5 }}>
        <Info size={13} color={t.tertiary} strokeWidth={1.8} />
        <Txt size={12.5} color={t.secondary}>
          {income > 0 ? (left < 0 ? 'Over income · ' : 'Left from income · ') : 'No income recorded this month'}
          {income > 0 && <Txt weight="semibold" size={12.5} color={left < 0 ? t.danger : t.text}>{hidden ? '•••' : formatCurrency(Math.abs(left))}</Txt>}
        </Txt>
        <ChevronRight size={14} color={t.tertiary} />
      </Pressable>
      <Txt size={13} color={t.secondary} style={{ marginTop: 26, marginBottom: 12 }}>Quick actions</Txt>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {actions.map(({ label, icon: Icon, onPress, primary }) => (
          <Pressable key={label} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ alignItems: 'center', gap: 8, flex: 1, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
            {primary ? (
              <GradientCircle size={50}><Icon size={20} color={t.onPrimary} strokeWidth={1.6} /></GradientCircle>
            ) : (
              <View style={{ width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.85)', borderWidth: 1, borderColor: t.border }}>
                <Icon size={20} color={t.text} strokeWidth={1.6} />
              </View>
            )}
            <Txt size={12} color={t.secondary}>{label}</Txt>
          </Pressable>
        ))}
      </View>
    </Card>
  )
}

function ChangePill({ pct, goodWhenUp }: { pct: number | null; goodWhenUp: boolean }) {
  const t = useTheme()
  if (pct == null || !isFinite(pct) || Math.abs(pct) > 300) return null
  const up = pct >= 0
  const good = up === goodWhenUp
  const color = good ? t.positive : t.danger
  const Icon = up ? TrendingUp : TrendingDown
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: good ? 'rgba(59,138,77,0.12)' : 'rgba(192,75,59,0.12)' }}>
      <Icon size={13} color={color} />
      <Txt weight="semibold" size={12} color={color}>{Math.abs(pct).toFixed(1)}%</Txt>
    </View>
  )
}

function StatCard({ label, value, pct, goodWhenUp, tone }: { label: string; value: number; pct: number | null; goodWhenUp: boolean; tone: 'income' | 'expense' }) {
  const t = useTheme()
  const Icon = tone === 'income' ? ArrowDownLeft : ArrowUpRight
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt weight="medium" size={13} color={t.secondary}>{label}</Txt>
        <IconChip label={label} size={34}><Icon size={16} color={tone === 'income' ? t.positive : t.want} strokeWidth={1.8} /></IconChip>
      </View>
      <Txt weight="medium" size={24} style={{ marginTop: 16, letterSpacing: -0.7, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>{formatCurrency(value)}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
        <ChangePill pct={pct} goodWhenUp={goodWhenUp} />
        <Txt size={12} color={t.tertiary}>vs last month</Txt>
      </View>
    </Card>
  )
}

/* ------------------------------------------------------------------ Upcoming */

function Upcoming({ loans, accounts, cardSpend }: { loans: Loan[]; accounts: PaymentAccount[]; cardSpend: Map<string, number> }) {
  const t = useTheme()
  const today = startOfDay(new Date())
  const items: { key: string; title: string; sub: string; amount: number; date: Date; icon: typeof Landmark; loanId?: string }[] = []
  for (const l of loans) {
    if (l.closed || l.kind !== 'borrowed' || !l.nextDueDate) continue
    const date = parseISO(l.nextDueDate)
    if (differenceInCalendarDays(date, today) > 45) continue
    items.push({ key: `l:${l.id}`, title: l.name, sub: 'Loan EMI', amount: l.emi ?? loanStats(l).emi, date, icon: Landmark, loanId: l.id })
  }
  for (const a of accounts) {
    const spent = cardSpend.get(a.id) ?? 0
    if (a.type !== 'credit_card' || !a.dueDay || spent <= 0) continue
    let d = setDate(today, Math.min(a.dueDay, 28))
    if (d < today) d = addMonths(d, 1)
    items.push({ key: `c:${a.id}`, title: a.label, sub: 'Card bill', amount: spent, date: d, icon: CreditCard })
  }
  items.sort((a, b) => a.date.getTime() - b.date.getTime())
  const when = (n: number) => (n < 0 ? `${-n} day${n === -1 ? '' : 's'} overdue` : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due in ${n} days`)
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <Txt weight="semibold" size={16}>Upcoming payments</Txt>
        {loans.length > 0 && <LinkAction label="View all" onPress={() => openSection('loans')} />}
      </View>
      {items.length === 0 ? (
        <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 24 }}>Nothing due in the next few weeks.</Txt>
      ) : (
        items.slice(0, 5).map((it) => {
          const n = differenceInCalendarDays(it.date, today)
          const Icon = it.icon
          return (
            <Pressable key={it.key} disabled={!it.loanId} onPress={() => it.loanId && router.push({ pathname: '/loans/[id]', params: { id: it.loanId } })} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={17} color={t.secondary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="medium" size={15} numberOfLines={1}>{it.title}</Txt>
                <Txt size={12} color={t.tertiary}>{it.sub}</Txt>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Txt weight="semibold" size={15} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(it.amount)}</Txt>
                <Txt size={12} color={n < 0 ? t.danger : n <= 3 ? t.warning : t.tertiary}>{when(n)}</Txt>
              </View>
            </Pressable>
          )
        })
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ Activity */

function Activity({ expenses, month, expenseTrend, incomeTrend }: { expenses: Expense[]; month: Date; expenseTrend: TrendPoint[]; incomeTrend: TrendPoint[] }) {
  const t = useTheme()
  const [range, setRange] = useState<'week' | 'months'>('week')
  const endTime = (isSameMonth(month, new Date()) ? startOfDay(new Date()) : startOfDay(addMonths(setDate(month, 1), 1).getTime() - 1)).getTime()
  const week = useMemo(() => {
    const end = new Date(endTime)
    const sum = (d: Date) => expenses.filter((e) => differenceInCalendarDays(parseISO(e.date), d) === 0).reduce((s, e) => s + e.amount, 0)
    const values = Array.from({ length: 7 }, (_, i) => subDays(end, 6 - i)).map((d) => ({ label: format(d, 'EEEEE'), full: format(d, 'EEE d MMM'), value: sum(d) }))
    const prev = Array.from({ length: 7 }, (_, i) => subDays(end, 13 - i)).reduce((s, d) => s + sum(d), 0)
    return { values, total: values.reduce((s, v) => s + v.value, 0), prev }
  }, [expenses, endTime])
  const bars: { label: string; full: string; value: number; income?: number }[] =
    range === 'week' ? week.values : expenseTrend.map((p, k) => ({ label: p.label, full: p.full, value: p.value, income: incomeTrend[k]?.value ?? 0 }))
  const total = range === 'week' ? week.total : expenseTrend.at(-1)?.value ?? 0
  const pct = range === 'week' ? (week.prev > 0 ? ((week.total - week.prev) / week.prev) * 100 : null) : pctChange(expenseTrend)
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flexShrink: 1 }}>
          <Txt weight="medium" size={13} color={t.secondary}>Spending activity</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
            <Txt weight="medium" size={30} style={{ letterSpacing: -1 }}>{formatCurrencyCompact(total)}</Txt>
            <ChangePill pct={pct} goodWhenUp={false} />
          </View>
          <Txt size={12} color={t.tertiary} style={{ marginTop: 2 }}>{range === 'week' ? 'Last 7 days, vs the 7 before' : 'Spent this month, vs last month'}</Txt>
        </View>
        <View style={{ flexDirection: 'row', borderRadius: 999, backgroundColor: t.surface, padding: 4 }} accessibilityRole="tablist">
          {(['week', 'months'] as const).map((r) => (
            <Pressable key={r} onPress={() => setRange(r)} accessibilityRole="tab" accessibilityState={{ selected: range === r }} style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: range === r ? t.primary : 'transparent' }}>
              <Txt weight="semibold" size={13} color={range === r ? t.onPrimary : t.secondary}>{r === 'week' ? 'Week' : '6M'}</Txt>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ marginTop: 12 }}>
        <Bars
          key={range}
          rows={bars.map((b) => ({ label: b.label, full: b.full, values: (b.income != null ? { income: b.income, spent: b.value } : { spent: b.value }) as Record<string, number> }))}
          series={range === 'week' ? [{ key: 'spent', label: 'Spent', color: t.accent }] : [{ key: 'income', label: 'Income', color: t.scheme === 'dark' ? '#5f7a5f' : '#a9cf98' }, { key: 'spent', label: 'Spent', color: t.accent }]}
          radius={range === 'week' ? 8 : 6}
        />
      </View>
    </Card>
  )
}

/* ------------------------------------------------------------------ Card visual */

function CardVisual({ accounts, cardSpend }: { accounts: PaymentAccount[]; cardSpend: Map<string, number> }) {
  const t = useTheme()
  const cards = accounts.filter((a) => a.type === 'credit_card').sort((a, b) => (cardSpend.get(b.id) ?? 0) - (cardSpend.get(a.id) ?? 0))
  const [i, setI] = useState(0)
  if (cards.length === 0) return null
  const a = cards[i % cards.length]
  const spent = cardSpend.get(a.id) ?? 0
  const used = a.creditLimit ? Math.min(100, (spent / a.creditLimit) * 100) : null
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <Txt weight="semibold" size={16}>Credit card</Txt>
        {cards.length > 1 && (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {cards.map((c, k) => (
              <Pressable key={c.id} onPress={() => setI(k)} accessibilityRole="tab" accessibilityLabel={c.label} accessibilityState={{ selected: k === i % cards.length }} hitSlop={8}>
                <View style={{ height: 8, width: k === i % cards.length ? 24 : 8, borderRadius: 4, backgroundColor: k === i % cards.length ? t.accent : t.border }} />
              </Pressable>
            ))}
          </View>
        )}
      </View>
      <View style={{ aspectRatio: 1.6, borderRadius: 22, overflow: 'hidden', padding: 20, justifyContent: 'space-between' }}>
        <HeroFill />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View>
            {a.bankName ? <Txt size={13} color="rgba(255,255,255,0.8)">{a.bankName}</Txt> : null}
            <Txt weight="semibold" size={17} color="#ffffff">{a.label}</Txt>
          </View>
          <View style={{ width: 34, height: 26, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)' }} />
        </View>
        <View>
          <Txt size={12} color="rgba(255,255,255,0.75)">Spent this month</Txt>
          <Txt weight="medium" size={28} color="#ffffff" style={{ letterSpacing: -0.8 }}>{formatCurrency(spent)}</Txt>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Txt size={14} color="rgba(255,255,255,0.9)" style={{ letterSpacing: 3 }}>•••• {a.last4 || '····'}</Txt>
          {a.creditLimit ? <Txt size={12} color="rgba(255,255,255,0.8)">Limit {formatCurrencyCompact(a.creditLimit)}</Txt> : null}
        </View>
      </View>
      {used != null && (
        <View style={{ marginTop: 14 }}>
          <Meter pct={used} color={used > 80 ? t.danger : t.accent} height={6} />
          <Txt size={12} color={t.tertiary} style={{ marginTop: 6 }}>{Math.round(used)}% of limit used{a.dueDay ? ` · bill due on the ${a.dueDay}` : ''}</Txt>
        </View>
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ Loans and accounts */
