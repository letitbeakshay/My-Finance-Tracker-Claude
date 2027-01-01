import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AppState, Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { format, parseISO } from 'date-fns'
import { ArrowDownLeft, Bell, CalendarDays, ChevronRight, CreditCard, FileText, HandHeart, MessageSquareHeart, PiggyBank, Plus, ReceiptText, Target, Users } from 'lucide-react-native'
import { formatCurrency, setCurrency } from '@shared/lib/currency'
import { FEEDBACK_ROW } from '@shared/lib/feedback'
import { resolveIcon } from '@shared/lib/emojiIcons'
import { ACTION_COLOR, GLANCE_COLOR, KIND_COLOR, greeting } from '@shared/lib/kinds'
import { useHomeSummary, type Change, type RecentRow } from '@shared/hooks/useHomeSummary'
import { useSettings, useSplitEvents, useSplits } from '@shared/hooks/useLiveData'
import { useNotices } from '@shared/lib/notices'
import { friendBalances, type Split } from '@shared/lib/splits'
import { HeroFill, Screen, Txt, useIsWide } from '@/components/ui'
import { FeedbackSheet } from '@/components/FeedbackSheet'
import { LoanDues } from '@/components/LoanDues'
import { ProfilePhoto } from '@/components/ProfilePhoto'
import { NoticesSheet } from '@/components/NoticesSheet'
import { openSection } from '@/components/section'
import { useAuth } from '@/lib/auth'
import { FONT, useTheme } from '@/theme'

const money = (n: number) => formatCurrency(n)
const SHADOW = '0px 1px 3px rgba(31,45,39,0.05)'

/** V2 Home, the same page as the web app's: greeting, spent against the budget, quick actions, recent money, a glance at the rest. */
export default function HomeScreen() {
  const t = useTheme()
  const wide = useIsWide()
  const { name } = useAuth()
  const home = useHomeSummary()
  const settings = useSettings()
  const now = useMemo(() => new Date(), [])
  const [telling, setTelling] = useState(false)

  // The money format follows the account's setting, as on the web.
  useEffect(() => {
    if (settings?.currency) setCurrency(settings.currency)
  }, [settings?.currency])

  const [bell, setBell] = useState(false)
  const { notices, unread, reload, markSeen } = useNotices()
  useEffect(() => {
    const sub = AppState.addEventListener('change', (now) => now === 'active' && reload())
    return () => sub.remove()
  }, [reload])

  const first = name?.trim().split(/\s+/)[0]
  const b = home?.budget

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 48, marginBottom: 28 }}>
      <Pressable onPress={() => router.navigate('/settings')} accessibilityRole="button" accessibilityLabel="Your profile" style={{ width: 44, height: 44, borderRadius: 22 }}>
        <ProfilePhoto name={name} size={44} textSize={17} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={13} color={t.secondary}>{greeting(now)}</Txt>
        <Txt weight="semibold" size={17} numberOfLines={1}>{first || 'Welcome'}</Txt>
      </View>
      <Pressable onPress={() => setBell(true)} accessibilityRole="button" accessibilityLabel={unread ? `Notifications, ${unread} new` : 'Notifications'} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center' }}>
        <Bell size={20} color={t.text} strokeWidth={1.75} />
        {unread > 0 && <View style={{ position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: t.danger, borderWidth: 2, borderColor: t.card }} />}
      </Pressable>
      <NoticesSheet
        open={bell}
        notices={notices}
        onClose={() => {
          setBell(false)
          markSeen()
        }}
      />
    </View>
  )

  if (!home) {
    return (
      <Screen maxWidth={wide ? 1080 : undefined}>
        {header}
        <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 40 }}>Loading…</Txt>
      </Screen>
    )
  }

  const left = (
    <View style={{ gap: 28, flex: wide ? 1 : undefined, minWidth: 0 }}>
      {/* The month's spending against the budget. The whole card opens Budgets. */}
      <Pressable onPress={() => openSection('budgets')} accessibilityRole="button" style={({ pressed }) => [{ borderRadius: 28, overflow: 'hidden' }, pressed && { transform: [{ scale: 0.99 }] }]}>
        <HeroFill />
        <View style={{ paddingHorizontal: 22, paddingVertical: 24, gap: 16 }}>
          <View style={{ gap: 6 }}>
            <Txt size={15} color="#C4DCD0">Spent in {format(home.month, 'MMMM')}</Txt>
            <Txt numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: FONT.semibold, fontSize: 56, lineHeight: 60, letterSpacing: -2.5, color: '#fff', fontVariant: ['tabular-nums'] }}>{money(home.spent)}</Txt>
          </View>
          <View accessibilityRole="image" accessibilityLabel={b ? `${b.pct} percent of your budget used` : 'No budget set'} style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, b?.pct ?? 0)}%`, height: 6, borderRadius: 3, backgroundColor: '#fff' }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            {b ? (
              <>
                <Txt weight="semibold" size={15} color="#fff" numberOfLines={1} style={{ flexShrink: 1 }}>{b.remaining >= 0 ? `${money(b.remaining)} left` : `${money(-b.remaining)} over`}</Txt>
                <Txt size={15} color="#C4DCD0" numberOfLines={1} style={{ flexShrink: 1 }}>of {money(b.limit)} budget</Txt>
              </>
            ) : (
              <Txt size={15} color="#C4DCD0">Set a budget to see what is left</Txt>
            )}
          </View>
        </View>
      </Pressable>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <ActionTile label="Expense" tone="expense" icon={(c) => <Plus size={22} color={c} strokeWidth={1.75} />} onPress={() => router.push('/add')} />
        <ActionTile label="Income" tone="income" icon={(c) => <ArrowDownLeft size={22} color={c} strokeWidth={1.75} />} onPress={() => router.push({ pathname: '/add', params: { kind: 'income' } })} />
        <ActionTile label="Give" tone="give" icon={(c) => <HandHeart size={22} color={c} strokeWidth={1.75} />} onPress={() => openSection('stewardship')} />
        <ActionTile label="Report" tone="plain" icon={(c) => <FileText size={20} color={c} strokeWidth={1.75} />} onPress={() => router.push('/report')} />
      </View>

      <LoanDues dues={home.loanDues} />

      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
          <Txt weight="semibold" size={19} style={{ letterSpacing: -0.3 }}>Recent transactions</Txt>
          <Pressable onPress={() => openSection('transactions')} accessibilityRole="link" style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Txt weight="medium" size={14} color={t.secondary}>See all</Txt>
            <ChevronRight size={16} color={t.secondary} strokeWidth={1.75} />
          </Pressable>
        </View>
        {home.recent.length === 0 ? (
          <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 20 }}>No expenses yet. Tap Expense to add your first one.</Txt>
        ) : (
          home.recent.map((r) => (
            <RecentItem key={r.key} row={r} onPress={() => router.push({ pathname: '/add', params: r.income ? { incomeId: r.income.id } : { id: r.expense?.id ?? '' } })} />
          ))
        )}
      </View>
    </View>
  )

  const right = (
    <View style={{ gap: 28, flex: wide ? 1 : undefined, minWidth: 0 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <SumTile label="Income" value={home.income} tint={ACTION_COLOR.income.soft} change={home.incomeChange} goodWhenUp onPress={() => openSection('income')} />
        <SumTile label="Expenses" value={home.spent} tint={ACTION_COLOR.expense.soft} change={home.expenseChange} goodWhenUp={false} onPress={() => openSection('expenses')} />
      </View>
      <View style={{ gap: 12 }}>
        <Txt weight="semibold" size={19} style={{ letterSpacing: -0.3 }}>At a glance</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Glance tone="upcoming" icon={(c) => <CalendarDays size={19} color={c} strokeWidth={1.75} />} label="Upcoming payments" value={money(home.upcoming.total)} status={home.upcoming.count === 0 ? 'Nothing due in 2 weeks' : `${home.upcoming.count} due in 2 weeks`} onPress={() => openSection('loans')} />
          <Glance tone="budgets" icon={(c) => <Target size={19} color={c} strokeWidth={1.75} />} label="Budgets" value={home.budgets.pct === null ? 'Not set' : `${home.budgets.pct}% used`} status={home.budgets.count === 0 ? 'Plan your month' : home.budgets.over === 0 ? 'All within limits' : `${home.budgets.over} over ${home.budgets.over === 1 ? 'its' : 'their'} limit`} onPress={() => openSection('budgets')} />
          <Glance tone="cards" icon={(c) => <CreditCard size={19} color={c} strokeWidth={1.75} />} label="Credit cards" value={money(home.cards.spent)} status={home.cards.count === 0 ? 'Nothing on cards yet' : `Spent on ${home.cards.count} card${home.cards.count === 1 ? '' : 's'}`} onPress={() => openSection('accounts')} />
          <Glance tone="giving" icon={(c) => <HandHeart size={19} color={c} strokeWidth={1.75} />} label="First fruits" value={money(home.giving.given)} status={home.giving.target <= 0 ? 'Add income to see your portion' : home.giving.remaining > 0 ? `${money(home.giving.remaining)} still to give` : 'Given in full'} onPress={() => openSection('stewardship')} />
          <Glance tone="reimbursements" icon={(c) => <ReceiptText size={19} color={c} strokeWidth={1.75} />} label="Reimbursements" value={money(home.reimbursements.total)} status={home.reimbursements.count === 0 ? 'Nothing waiting' : `${home.reimbursements.count} waiting`} onPress={() => openSection('reimbursements')} />
          <Glance tone="savings" icon={(c) => <PiggyBank size={19} color={c} strokeWidth={1.75} />} label="Savings" value={money(home.savings.saved)} status={home.savings.count === 0 ? 'Start a savings plan' : `In ${home.savings.count} plan${home.savings.count === 1 ? '' : 's'}`} onPress={() => openSection('savings')} />
          <SplitsGlance />
        </View>
      </View>
      <Pressable onPress={() => setTelling(true)} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 62, borderRadius: 22, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: t.card, boxShadow: SHADOW, opacity: pressed ? 0.6 : 1 })}>
        <MessageSquareHeart size={20} color={t.text} strokeWidth={1.7} />
        <Txt weight="medium" size={16} style={{ flex: 1 }}>{FEEDBACK_ROW}</Txt>
        <ChevronRight size={18} color={t.secondary} strokeWidth={1.7} />
      </Pressable>
    </View>
  )

  return (
    <Screen maxWidth={wide ? 1080 : undefined}>
      {header}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 32 : 28, alignItems: wide ? 'flex-start' : 'stretch' }}>
        {left}
        {right}
      </View>
      <View style={{ height: 24 }} />
      <FeedbackSheet open={telling} onClose={() => setTelling(false)} />
    </Screen>
  )
}

function ActionTile({ label, tone, icon, onPress }: { label: string; tone: keyof typeof ACTION_COLOR; icon: (color: string) => ReactNode; onPress: () => void }) {
  const t = useTheme()
  const c = ACTION_COLOR[tone]
  const plain = tone === 'plain'
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [{ flex: 1, minWidth: 0, height: 82, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: c.tint, boxShadow: `inset 0px 0px 0px 1px ${c.ring}` }, pressed && { transform: [{ scale: 0.95 }] }]}>
      <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: plain ? c.soft : c.ink }}>{icon(plain ? c.ink : t.onType)}</View>
      <Txt weight="semibold" size={13} color={t.text} numberOfLines={1}>{label}</Txt>
    </Pressable>
  )
}

function RecentItem({ row, onPress }: { row: RecentRow; onPress: () => void }) {
  const t = useTheme()
  const c = KIND_COLOR[row.colour]
  const Icon = (row.category ? resolveIcon(row.category.icon, row.category.name) : ArrowDownLeft) as unknown as typeof ArrowDownLeft
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${row.title}, ${row.kind === 'income' ? 'received' : 'spent'} ${money(row.amount)}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: c.tint }}>
        <Icon size={19} color={c.ink} strokeWidth={1.75} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt weight="medium" size={15} numberOfLines={1}>{row.title}</Txt>
        <Txt size={13} color={t.secondary} numberOfLines={1}>{row.subtitle}</Txt>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Txt weight="semibold" size={15} color={row.kind === 'income' ? t.positive : t.text} style={{ fontVariant: ['tabular-nums'] }}>
          {row.kind === 'income' ? '+' : '−'}
          {money(row.amount)}
        </Txt>
        <Txt size={13} color={t.secondary}>{format(parseISO(row.date), 'd MMM')}</Txt>
      </View>
    </Pressable>
  )
}

function SumTile({ label, value, tint, change, goodWhenUp, onPress }: { label: string; value: number; tint: string; change: Change | null; goodWhenUp: boolean; onPress: () => void }) {
  const t = useTheme()
  const good = change ? change.up === goodWhenUp : true
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ flex: 1, minWidth: 0, borderRadius: 22, overflow: 'hidden', padding: 16, gap: 4, backgroundColor: tint, boxShadow: SHADOW }, pressed && { transform: [{ scale: 0.98 }] }]}>
      <Txt size={14} color={t.secondary}>{label}</Txt>
      <Txt weight="semibold" size={23} numberOfLines={1} adjustsFontSizeToFit style={{ letterSpacing: -0.4, fontVariant: ['tabular-nums'] }}>{money(value)}</Txt>
      <Txt weight="medium" size={13} numberOfLines={2} color={change ? (good ? t.positive : t.danger) : t.secondary}>
        {change ? `${change.pct.toFixed(1)}% ${change.up ? 'more' : 'less'} than ${change.prevLabel}` : 'This month so far'}
      </Txt>
    </Pressable>
  )
}

/** Splits with friends: what friends owe you, across every split. */
function SplitsGlance() {
  const splits = useSplits()
  const events = useSplitEvents()
  const list = (splits ?? []).filter((x): x is Split => !!x)
  const friends = friendBalances(list, events ?? new Map())
  const owed = friends.reduce((a, f) => a + Math.max(0, f.balance), 0)
  const owe = friends.reduce((a, f) => a + Math.max(0, -f.balance), 0)
  const claims = friends.reduce((a, f) => a + f.claims, 0)
  return (
    <Glance
      tone="splits"
      icon={(c) => <Users size={19} color={c} strokeWidth={1.75} />}
      label="Splits with friends"
      value={list.length === 0 ? 'Split a bill' : `${money(owed)} to come back`}
      status={list.length === 0 ? 'Share a bill, friends see their share' : claims > 0 ? `${claims} ${claims === 1 ? 'friend says they' : 'friends say they'} paid` : owe > 0 ? `You owe ${money(owe)}` : owed > 0 ? 'Waiting on friends' : 'All settled'}
      onPress={() => router.push('/splits')}
    />
  )
}

function Glance({ tone, icon, label, value, status, onPress }: { tone: keyof typeof GLANCE_COLOR; icon: (color: string) => ReactNode; label: string; value: string; status: string; onPress: () => void }) {
  const t = useTheme()
  const c = GLANCE_COLOR[tone]
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}, ${value}, ${status}`} style={({ pressed }) => [{ flexBasis: '45%', flexGrow: 1, minWidth: 0, borderRadius: 22, overflow: 'hidden', padding: 16, gap: 10, backgroundColor: c.tint, boxShadow: SHADOW }, pressed && { transform: [{ scale: 0.98 }] }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ink }}>{icon(t.onType)}</View>
        <ChevronRight size={18} color={t.secondary} strokeWidth={1.75} />
      </View>
      <View style={{ gap: 2 }}>
        <Txt size={14} color={t.secondary} numberOfLines={2}>{label}</Txt>
        <Txt weight="semibold" size={22} numberOfLines={1} adjustsFontSizeToFit style={{ letterSpacing: -0.45, fontVariant: ['tabular-nums'] }}>{value}</Txt>
        <Txt weight="medium" size={13} color={c.ink} numberOfLines={2}>{status}</Txt>
      </View>
    </Pressable>
  )
}
