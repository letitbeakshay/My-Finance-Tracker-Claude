import { useMemo, useState, type ReactNode } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { format, parseISO, subDays } from 'date-fns'
import { Check, ChevronDown, ChevronRight, Gift, GripVertical, HandHeart, Home, PiggyBank, Plus, Receipt, Search, Sparkles, Trash2, Users, X, type LucideIcon } from 'lucide-react-native'
import { expenseRepo, categoryRepo, incomeRepo } from '@shared/db/repository'
import { useEffectiveBudgets, useIncomes, usePaymentAccounts, useSavingsPlans } from '@shared/hooks/useLiveData'
import { budgetProgress, type BudgetLine } from '@shared/lib/budgets'
import { buildTree, categoryPath, parentMap, suggestedType } from '@shared/lib/categoryTree'
import { formatCurrency, getCurrency } from '@shared/lib/currency'
import { ACCOUNT_ICONS } from '@shared/lib/dataIcons'
import { frequentExpenses } from '@shared/lib/frequent'
import { KIND_COLOR, categoryKind } from '@shared/lib/kinds'
import { lastAccountFor, mostUsedAccountFor, rememberAccount } from '@shared/lib/lastAccount'
import { PAYMENT_METHOD_ICONS, PAYMENT_METHODS } from '@shared/lib/paymentIcons'
import { pendingReimbursements, reimbursableIds } from '@shared/lib/reimbursement'
import { VERSES } from '@shared/lib/scripture'
import { suggestFromNote } from '@shared/lib/suggest'
import { PAYMENT_METHOD_ACCOUNT_TYPE, PAYMENT_METHOD_LABELS, type Category, type ExpenseType, type Income, type PaymentAccount, type PaymentMethod, type SavingsPlan } from '@shared/types'
import { NO_OUTLINE, Screen, Txt } from '@/components/ui'
import { Choice, ChoiceRow, Sheet, confirm, errorText, goBack, toAmount } from '@/components/kit'
import { CatIcon, DateBox, Field, GreenFill, Label, PillSwitch, Ruler, StepFooter, StepHeader, StepTitle, V2 } from '@/components/addkit'
import { DragList } from '@/components/DragList'
import { CategoryForm } from '@/components/sections/Categories'
import { useMonth } from '@/lib/month'
import { FONT } from '@/theme'
import { fill, ink } from '@shared/lib/tones'

const TYPES: { value: ExpenseType; label: string; hint: string; icon: LucideIcon }[] = [
  { value: 'need', label: 'Need', hint: 'Essentials like rent, food, bills and fuel', icon: Home },
  { value: 'want', label: 'Want', hint: 'Nice to have, but not essential', icon: Gift },
  { value: 'savings', label: 'Savings', hint: 'Money set aside for the future', icon: PiggyBank },
  { value: 'giving', label: 'Giving', hint: 'Tithe, offerings and helping others', icon: HandHeart },
]
const STEPS = ['Amount', 'Category', 'Type', 'Payment'] as const
const COST_QUESTIONS = ['Is this a need, or a want?', 'Have I prayed about it?', 'Can I pay for it without debt?', 'Could I wait a few days?']

type Params = { kind?: string; repeat?: string; id?: string; incomeId?: string; type?: string; plan?: string; amount?: string; note?: string }

/**
 * Add or change an expense or income. A new expense goes step by step (amount, category, type, how you paid),
 * like the web app; changing one shows everything on one page. It all saves through the same code as the web app.
 */
export default function AddScreen() {
  const p = useLocalSearchParams<Params>()
  const m = useMonth()
  const incomes = useIncomes()
  const accounts = usePaymentAccounts()
  const plans = useSavingsPlans()
  // Wait for the data, so the form starts with the right values (the entry being changed, your usual account).
  if (m.loading || !incomes || !accounts || !plans) {
    return (
      <Screen bottomSpace={false} maxWidth={560}>
        <View style={{ paddingTop: 80, alignItems: 'center' }}>
          <ActivityIndicator />
        </View>
      </Screen>
    )
  }
  return <AddForm p={p} m={m} incomes={incomes} accounts={accounts} plans={plans} />
}

function AddForm({ p, m, incomes, accounts, plans }: { p: Params; m: ReturnType<typeof useMonth>; incomes: Income[]; accounts: PaymentAccount[]; plans: SavingsPlan[] }) {
  const editing = p.id ? m.expenses.find((e) => e.id === p.id) : undefined
  const editingIncome = p.incomeId ? incomes.find((i) => i.id === p.incomeId) : undefined
  const template = editing ?? (p.repeat ? m.expenses.find((e) => e.id === p.repeat) : undefined)
  const isEdit = !!(p.id || p.incomeId)
  const presetType = (['need', 'want', 'savings', 'giving'] as const).find((x) => x === p.type)
  const today = format(new Date(), 'yyyy-MM-dd')

  function usualAccount(next: PaymentMethod) {
    const type2 = PAYMENT_METHOD_ACCOUNT_TYPE[next]
    const ids = new Set(accounts.filter((a) => type2 && (a.type === type2 || (type2 === 'debit_card' && a.type === 'bank_account'))).map((a) => a.id))
    const usual = mostUsedAccountFor(next, m.expenses, ids)
    const last = lastAccountFor(next)
    return usual ?? (last && ids.has(last) ? last : undefined)
  }

  const [kind, setKind] = useState<'expense' | 'income'>(p.kind === 'income' || p.incomeId ? 'income' : 'expense')
  const [step, setStep] = useState(0)
  const [amount, setAmount] = useState(editingIncome ? String(editingIncome.amount) : template ? String(template.amount) : (p.amount ?? ''))
  const [date, setDate] = useState(editingIncome?.date ?? editing?.date ?? today)
  const [note, setNote] = useState(editingIncome?.notes ?? template?.notes ?? p.note ?? '')
  const [categoryId, setCategoryId] = useState<string | undefined>(template?.categoryId)
  const [type, setType] = useState<ExpenseType | undefined>(template?.type ?? presetType)
  const [typeTouched, setTypeTouched] = useState(!!(template || presetType))
  const [necessary, setNecessary] = useState<boolean | undefined>(template ? template.pleasesGod : presetType === 'giving' ? true : undefined)
  const [method, setMethod] = useState<PaymentMethod>(template?.paymentMethod ?? 'upi')
  const [accountId, setAccountId] = useState<string | undefined>(editingIncome ? editingIncome.accountId : template ? template.accountId : usualAccount('upi'))
  const [planId, setPlanId] = useState<string | undefined>(template?.savingsPlanId ?? p.plan ?? lastAccountFor('savings_plan') ?? undefined)
  const [source, setSource] = useState(editingIncome?.source ?? '')
  const [isReimb, setIsReimb] = useState(false)
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [pausing, setPausing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dayPicker, setDayPicker] = useState(false)
  const [accountPicker, setAccountPicker] = useState(false)
  const [done, setDone] = useState<string | null>(null)

  const value = toAmount(amount)
  const byId = m.byId
  const category = categoryId ? byId.get(categoryId) : undefined

  // Accounts that fit how you paid: banks for UPI and transfers, cards for cards; banks for income.
  const accountType = kind === 'income' ? 'bank_account' : PAYMENT_METHOD_ACCOUNT_TYPE[method]
  const fitting = useMemo(() => accounts.filter((a) => !a.archived && accountType && (a.type === accountType || (accountType === 'debit_card' && a.type === 'bank_account'))), [accounts, accountType])

  function pickMethod(next: PaymentMethod) {
    setMethod(next)
    setAccountId(usualAccount(next))
  }

  function pickCategory(c: Category) {
    setCategoryId(c.id)
    const s = suggestedType(c, byId)
    if (s && !typeTouched) setType(s)
  }

  // This month's budget lines, by category, for the month of the expense.
  const editingId = editing?.id
  const budgets = useEffectiveBudgets(parseISO(date))
  const reimbursable = useMemo(() => reimbursableIds(m.categories), [m.categories])
  const budgetLines = useMemo(() => {
    if (!budgets) return new Map<string, BudgetLine>()
    const others = m.expenses.filter((e) => e.id !== editingId)
    const progress = budgetProgress(budgets, others, parseISO(date), { parents: parentMap(m.categories), reimbursable })
    return new Map(progress.categories.map((l) => [l.categoryId!, l]))
  }, [budgets, m.expenses, m.categories, date, editingId, reimbursable])

  // A guess from your history while you type the note.
  const suggestion = useMemo(() => (isEdit || kind === 'income' ? null : suggestFromNote(note, m.expenses)), [note, m.expenses, isEdit, kind])
  const suggestedCategory = suggestion ? byId.get(suggestion.categoryId) : undefined
  const showSuggestion = !!suggestion && !!suggestedCategory && suggestion.categoryId !== categoryId

  function applySuggestion() {
    if (!suggestion) return
    setCategoryId(suggestion.categoryId)
    setType(suggestion.type)
    setTypeTouched(true)
    setNecessary(suggestion.pleasesGod ?? (suggestion.type === 'giving' ? true : undefined))
    setMethod(suggestion.paymentMethod)
    setAccountId(suggestion.accountId)
    if (suggestion.savingsPlanId) setPlanId(suggestion.savingsPlanId)
  }

  // Money paid back: expenses kept for someone else that are still waiting.
  const pending = useMemo(() => pendingReimbursements(m.expenses, reimbursable).sort((a, b) => (a.date < b.date ? 1 : -1)), [m.expenses, reimbursable])
  const tickedTotal = pending.filter((e) => ticked.has(e.id)).reduce((s, e) => s + e.amount, 0)

  const stepOk = [value > 0 && !!date, !!categoryId && necessary !== undefined, !!type, true]
  const pauseThreshold = m.settings?.pauseThreshold ?? 2000

  async function save(skipPause = false) {
    setError(null)
    if (!(value > 0)) return setError('Enter an amount.')
    if (kind === 'expense') {
      if (!categoryId) return setError('Pick a category.')
      if (necessary === undefined) return setError('Answer: was this necessary?')
      if (!type) return setError('Pick a type: need, want, savings or giving.')
      if (!skipPause && !isEdit && type === 'want' && pauseThreshold > 0 && value >= pauseThreshold) return setPausing(true)
    } else if (!isReimb && !source.trim()) return setError('Where did the money come from?')
    setPausing(false)
    setBusy(true)
    try {
      if (kind === 'income' && isReimb && !editingIncome) {
        await expenseRepo.settleReimbursements(pending.filter((e) => ticked.has(e.id)), { amount: value, date, accountId })
      } else if (kind === 'income') {
        const values = { amount: value, source: source.trim() || 'Income', date, notes: note.trim() || undefined, accountId }
        if (editingIncome) await incomeRepo.update(editingIncome.id, values)
        else await incomeRepo.add(values)
      } else {
        const plan = type === 'savings' && plans.some((x) => x.id === planId) ? planId : undefined
        const values = {
          amount: value,
          categoryId: categoryId!,
          type: type!,
          paymentMethod: method,
          accountId: PAYMENT_METHOD_ACCOUNT_TYPE[method] ? accountId : undefined,
          notes: note.trim() || undefined,
          pleasesGod: necessary,
          savingsPlanId: plan,
          date,
        }
        if (editing) await expenseRepo.update(editing.id, values)
        else await expenseRepo.add(values)
        rememberAccount(method, values.accountId)
        if (plan) rememberAccount('savings_plan', plan)
      }
      goBack()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    const ok = await confirm(kind === 'income' ? 'Delete this income?' : 'Delete this expense?', 'It will be removed from every total.')
    if (!ok) return
    setBusy(true)
    try {
      if (editingIncome) await incomeRepo.remove(editingIncome.id)
      else if (editing) await expenseRepo.remove(editing.id)
      goBack()
    } catch (e) {
      setError(errorText(e, 'Could not delete. Check your internet and try again.'))
      setBusy(false)
    }
  }

  const days = useMemo(() => {
    const list = Array.from({ length: 14 }, (_, i) => format(subDays(new Date(), i), 'yyyy-MM-dd'))
    return list.includes(date) ? list : [date, ...list]
  }, [date])
  const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd')
  const dayLabel = (d: string) => (d === today ? 'Today' : d === yesterday ? 'Yesterday' : format(parseISO(d), 'EEE d MMM'))

  /* ----------------------------------------------------------- sections */

  const wizard = kind === 'expense' && !isEdit
  const lastStep = step === STEPS.length - 1

  const amountBig = (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' }}>
      <Txt weight="semibold" size={60} color={amount ? V2.ink : ink('#9AA59F')} style={{ letterSpacing: -3, lineHeight: 66 }}>{getCurrency().symbol.trim()}</Txt>
      <TextInput
        value={amount}
        onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={ink('#9AA59F')}
        autoFocus={!isEdit && !template && !p.amount}
        accessibilityLabel="Amount"
        style={[NO_OUTLINE, { fontFamily: FONT.semibold, fontSize: 60, letterSpacing: -3, color: V2.ink, width: Math.min(300, 8 + Math.max(1, amount.length) * 36), paddingVertical: 0, fontVariant: ['tabular-nums'] }]}
      />
    </View>
  )

  const noteAndDate = (
    <View style={{ gap: 16 }}>
      <View>
        <Label>Note</Label>
        <Field value={note} onChangeText={setNote} placeholder="Add a note" accessibilityLabel="Note" />
        {showSuggestion && (
          <Pressable onPress={applySuggestion} accessibilityRole="button" style={({ pressed }) => ({ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 18, backgroundColor: fill('#E3EFE8'), opacity: pressed ? 0.85 : 1 })}>
            <Sparkles size={18} color={V2.greenInk} />
            <View style={{ flex: 1 }}>
              <Txt weight="semibold" size={14}>{`${suggestedCategory!.name} · ${PAYMENT_METHOD_LABELS[suggestion!.paymentMethod]}`}</Txt>
              <Txt size={13} color={V2.muted}>Like before. Tap to fill it in.</Txt>
            </View>
            <Txt weight="semibold" size={14} color={V2.greenInk}>Use</Txt>
          </Pressable>
        )}
      </View>
      <View>
        <Label>Date</Label>
        <DateBox value={date} onChange={setDate} onOpen={() => setDayPicker(true)} />
      </View>
    </View>
  )

  const amountSection = (
    <View key="amount" style={{ gap: 22 }}>
      <View style={{ gap: 14, paddingTop: 18, paddingBottom: 10, alignItems: 'center' }}>
        <Ruler value={value > 0 ? value : 0} onChange={(v) => setAmount(v ? String(v) : '')} />
        {amountBig}
      </View>
      {noteAndDate}
      {kind === 'expense' && !isEdit && <Frequent m={m} onSaved={(text) => setDone(text)} />}
    </View>
  )

  const categorySection = (
    <View key="category" style={{ gap: 26 }}>
      <View style={{ gap: 12 }}>
        <Txt weight="semibold" size={19} style={{ letterSpacing: -0.3 }}>{value > 0 ? `Was this ${formatCurrency(value)} necessary?` : 'Was this necessary?'}</Txt>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <YesNo label="Yes" icon={Check} on={necessary === true} onPress={() => setNecessary(true)} />
          <YesNo label="No" icon={X} on={necessary === false} onPress={() => setNecessary(false)} />
        </View>
        <Txt size={13} color={V2.muted} style={{ lineHeight: 18 }}>{`“${VERSES.glory.text}” ${VERSES.glory.ref}`}</Txt>
      </View>
      <CategoryCards categories={m.categories} byId={byId} value={categoryId} onPick={pickCategory} lines={budgetLines} amount={value > 0 ? value : 0} />
      {category && suggestedType(category, byId) === 'savings' && <PlanPicker plans={plans} value={planId} onChange={setPlanId} title="Which savings plan is this for?" />}
    </View>
  )

  const typeSection = (
    <View key="type">
      <Txt weight="semibold" size={22} style={{ letterSpacing: -0.4 }}>What was this spending?</Txt>
      <Txt size={15} color={V2.muted} style={{ marginTop: 6, marginBottom: 20 }}>
        {category && suggestedType(category, byId) ? `We picked the usual one for ${category.name}.` : 'Pick the one that fits best.'}
      </Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {TYPES.map((x) => {
          // The usual type is picked for you but only outlined; it turns green once you tap a card.
          const selected = type === x.value && typeTouched
          const preset = type === x.value && !typeTouched
          const k = KIND_COLOR[x.value]
          const suggestedHere = !!category && suggestedType(category, byId) === x.value
          const Icon = x.icon
          return (
            <Pressable
              key={x.value}
              onPress={() => {
                setType(x.value)
                setTypeTouched(true)
                if (x.value === 'giving' && necessary === undefined) setNecessary(true)
                if (wizard) setStep(3)
              }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => ({ width: '48.5%', flexGrow: 1, minHeight: 168, borderRadius: 22, padding: 16, paddingBottom: 20, backgroundColor: selected ? V2.green : V2.card, borderWidth: 2, borderColor: preset ? k.ink : 'transparent', boxShadow: selected ? undefined : V2.shadow, transform: [{ scale: pressed ? 0.98 : 1 }] })}
            >
              {suggestedHere && <Txt weight="semibold" size={13} color={selected ? '#FDE6BC' : k.ink} style={{ position: 'absolute', top: 12, right: 14 }}>Suggested</Txt>}
              <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? V2.greenDeep : k.tint }}>
                <Icon size={21} color={selected ? V2.onGreen : k.ink} strokeWidth={1.8} />
              </View>
              <Txt weight="semibold" size={19} color={selected ? V2.onGreen : V2.ink} style={{ marginTop: 16 }}>{x.label}</Txt>
              <Txt size={14} color={selected ? V2.greenPale : V2.muted} style={{ marginTop: 4, lineHeight: 19 }}>{x.hint}</Txt>
            </Pressable>
          )
        })}
      </View>
      {!wizard && type === 'savings' && <View style={{ marginTop: 20 }}><PlanPicker plans={plans} value={planId} onChange={setPlanId} title="Into which savings?" /></View>}
    </View>
  )

  const accountList = accountType ? (
    <View style={{ gap: 10 }}>
      {fitting.map((a) => {
        const on = accountId === a.id
        const Icon = ACCOUNT_ICONS[a.type] as unknown as LucideIcon
        return (
          <Pressable
            key={a.id}
            onPress={() => setAccountId(on ? undefined : a.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => ({ minHeight: 64, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 22, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: on ? V2.green : V2.card, boxShadow: on ? undefined : V2.shadow, transform: [{ scale: pressed ? 0.99 : 1 }] })}
          >
            {on && <GreenFill radius={22} />}
            <View><Icon size={22} color={on ? V2.onGreen : V2.ink} strokeWidth={1.8} /></View>
            <View style={{ flex: 1 }}>
              <Txt weight="semibold" size={16} color={on ? V2.onGreen : V2.ink}>{a.label}</Txt>
              {(a.bankName || a.last4) && <Txt size={13} color={on ? V2.greenPale : V2.muted} numberOfLines={1}>{[a.bankName, a.last4 ? `ending ${a.last4}` : null].filter(Boolean).join(', ')}</Txt>}
            </View>
            {on && <View><Check size={20} color={V2.onGreen} /></View>}
          </Pressable>
        )
      })}
      <Pressable onPress={() => router.push('/payment-accounts')} accessibilityRole="button" style={{ height: 56, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: V2.dashed, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <Plus size={18} color={V2.ink} />
        <Txt weight="semibold" size={15}>{accountType === 'credit_card' ? 'Add card' : 'Add account'}</Txt>
      </Pressable>
    </View>
  ) : null

  const paidSection = (
    <View key="paid" style={{ gap: 24 }}>
      {wizard && (
        <View style={{ alignItems: 'center' }}>
          <Txt weight="semibold" size={60} style={{ letterSpacing: -3, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>{formatCurrency(value > 0 ? value : 0)}</Txt>
          <Txt size={15} color={V2.muted} style={{ marginTop: 10, textAlign: 'center' }}>{[category ? categoryPath(category, byId) : null, format(parseISO(date), 'd MMM yyyy')].filter(Boolean).join(', ')}</Txt>
          {categoryId && reimbursable.has(categoryId) && (
            <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: KIND_COLOR.record.tint }}>
              <Receipt size={14} color={KIND_COLOR.record.ink} />
              <Txt weight="semibold" size={13} color={KIND_COLOR.record.ink}>Tracked for reimbursement</Txt>
            </View>
          )}
        </View>
      )}
      {wizard && type === 'savings' && <PlanPicker plans={plans} value={planId} onChange={setPlanId} title="Which savings plan?" />}
      <View>
        <StepTitle>How did you pay?</StepTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PAYMENT_METHODS.map((pm) => {
            const on = method === pm
            const Icon = PAYMENT_METHOD_ICONS[pm] as unknown as LucideIcon
            return (
              <Pressable key={pm} onPress={() => pickMethod(pm)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ height: 44, paddingLeft: 14, paddingRight: 16, borderRadius: 22, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: on ? V2.green : V2.card }}>
                {on && <GreenFill radius={22} />}
                <View><Icon size={17} color={on ? V2.onGreen : V2.ink} strokeWidth={1.8} /></View>
                <Txt weight={on ? 'semibold' : 'medium'} size={14} color={on ? V2.onGreen : V2.ink}>{PAYMENT_METHOD_LABELS[pm]}</Txt>
              </Pressable>
            )
          })}
        </View>
      </View>
      {accountType && (
        <View>
          <StepTitle>{accountType === 'credit_card' ? 'Which credit card?' : accountType === 'debit_card' ? 'Which debit card or account?' : method === 'upi' ? 'Which bank is this UPI from?' : 'Which bank account?'}</StepTitle>
          {accountList}
        </View>
      )}
    </View>
  )

  const incomeSection = (
    <View key="income" style={{ gap: 16 }}>
      {pending.length > 0 && !editingIncome && (
        <View style={{ gap: 10 }}>
          <Txt weight="semibold" size={19} style={{ letterSpacing: -0.3 }}>Is this money paid back to you?</Txt>
          <PillSwitch
            label="Is this money paid back to you?"
            tone="green"
            value={isReimb ? 'yes' : 'no'}
            onChange={(v) => setIsReimb(v === 'yes')}
            options={[
              { value: 'no', label: 'No, it is income' },
              { value: 'yes', label: 'Yes, a reimbursement' },
            ]}
          />
        </View>
      )}
      {isReimb && (
        <View style={{ gap: 10 }}>
          <Txt weight="semibold" size={19} style={{ letterSpacing: -0.3 }}>Which expenses did it cover?</Txt>
          {pending.map((e) => {
            const on = ticked.has(e.id)
            return (
              <Pressable
                key={e.id}
                onPress={() => {
                  const next = new Set(ticked)
                  if (on) next.delete(e.id)
                  else next.add(e.id)
                  setTicked(next)
                  const total = pending.filter((x) => next.has(x.id)).reduce((s, x) => s + x.amount, 0)
                  setAmount(total ? String(Math.round(total * 100) / 100) : '')
                  if (!source.trim()) setSource('Reimbursement')
                }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 14, borderRadius: 22, backgroundColor: on ? fill('#E3EFE8') : V2.card, boxShadow: on ? undefined : V2.shadow }}
              >
                <View style={{ width: 22, height: 22, borderRadius: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? V2.green : 'transparent', borderWidth: on ? 0 : 1.5, borderColor: V2.muted }}>
                  {on && <Check size={15} color={V2.onGreen} strokeWidth={3} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Txt weight="semibold" size={16}>{e.notes || 'Reimbursable expense'}</Txt>
                  <Txt size={13} color={V2.muted}>{format(parseISO(e.date), 'd MMM')}</Txt>
                </View>
                <Txt weight="semibold" size={16} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(e.amount)}</Txt>
              </Pressable>
            )
          })}
          {ticked.size > 0 && value !== tickedTotal && <Txt size={13} color={V2.closeText}>{`You ticked ${formatCurrency(tickedTotal)} but entered ${formatCurrency(value > 0 ? value : 0)}. Check the amount.`}</Txt>}
        </View>
      )}
      <View>
        <Label>Source</Label>
        <Field value={source} onChangeText={setSource} placeholder="e.g. Salary" accessibilityLabel="Source" />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Label>Amount</Label>
          <Field value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" placeholder={`${getCurrency().symbol.trim()}0`} accessibilityLabel="Amount" />
        </View>
        <View style={{ flex: 1 }}>
          <Label>Date</Label>
          <DateBox value={date} onChange={setDate} onOpen={() => setDayPicker(true)} long />
        </View>
      </View>
      {fitting.length > 0 && (
        <View>
          <Label>Received in</Label>
          <Pressable onPress={() => setAccountPicker(true)} accessibilityRole="button" accessibilityLabel="Received in" style={{ height: 56, borderRadius: 18, backgroundColor: V2.card, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Txt weight={accountId ? 'medium' : 'regular'} size={16} color={accountId ? V2.ink : ink('#6F7A73')} numberOfLines={1} style={{ flex: 1 }}>{fitting.find((a) => a.id === accountId)?.label ?? 'Optional'}</Txt>
            <ChevronDown size={18} color={V2.muted} />
          </Pressable>
        </View>
      )}
      <View>
        <Label>Notes</Label>
        <Field value={note} onChangeText={setNote} placeholder="Optional" accessibilityLabel="Notes" />
      </View>
    </View>
  )

  let body: ReactNode
  if (kind === 'income') body = incomeSection
  else if (!wizard) body = [amountSection, categorySection, typeSection, paidSection]
  else body = [amountSection, categorySection, typeSection, paidSection][step]

  const canSave = kind === 'income' ? value > 0 && (isReimb ? ticked.size > 0 : !!source.trim()) : true
  const footer = pausing ? null : wizard && !lastStep ? (
    <StepFooter onBack={step > 0 ? () => setStep(step - 1) : undefined} onNext={() => setStep(step + 1)} nextLabel="Next" disabled={!stepOk[step]} />
  ) : (
    <StepFooter
      onBack={wizard ? () => setStep(step - 1) : undefined}
      onNext={() => save()}
      nextLabel={isEdit ? 'Save changes' : kind === 'income' ? (isReimb ? 'Record money paid back' : 'Add income') : 'Save expense'}
      disabled={!canSave}
      busy={busy}
    />
  )

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen bottomSpace={false} maxWidth={560} footer={footer}>
        <View style={{ gap: 22 }}>
          <StepHeader
            title={isEdit ? (kind === 'income' ? 'Change income' : 'Change expense') : wizard ? STEPS[step] : 'Income'}
            step={wizard ? step : undefined}
            total={wizard ? STEPS.length : undefined}
            onClose={() => goBack()}
            right={
              isEdit ? (
                <Pressable onPress={remove} accessibilityRole="button" accessibilityLabel="Delete" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: V2.card, alignItems: 'center', justifyContent: 'center' }}>
                  <Trash2 size={18} color={V2.over} strokeWidth={1.8} />
                </Pressable>
              ) : undefined
            }
          />

          {editing && (
            <Pressable onPress={() => router.replace({ pathname: '/splits', params: { expense: editing.id } })} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, backgroundColor: V2.card, padding: 14, opacity: pressed ? 0.85 : 1 })}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: fill('#F3DCE1'), alignItems: 'center', justifyContent: 'center' }}>
                <Users size={18} color={ink('#A3445A')} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="semibold" size={15}>Split with friends</Txt>
                <Txt size={13} color={V2.muted}>Share this bill; each friend sees their part</Txt>
              </View>
              <ChevronRight size={18} color={V2.muted} />
            </Pressable>
          )}

          {!isEdit && (step === 0 || kind === 'income') && (
            <PillSwitch
              label="What are you adding?"
              value={kind}
              onChange={(k) => {
                setKind(k)
                setStep(0)
                setAccountId(undefined)
              }}
              options={[
                { value: 'expense', label: 'Expense' },
                { value: 'income', label: 'Income' },
              ]}
            />
          )}

          {body}

          {done && (
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 44, borderRadius: 22, backgroundColor: V2.green }}>
              <Txt size={14} color={V2.onGreen} numberOfLines={1} style={{ flex: 1 }}>{done}</Txt>
            </View>
          )}

          {pausing && (
            <View style={{ backgroundColor: V2.card, borderRadius: 22, padding: 18, boxShadow: V2.shadow }}>
              <Txt weight="semibold" size={19}>Count the cost</Txt>
              <Txt size={14} color={V2.muted} style={{ marginTop: 4 }}>{`${formatCurrency(value)} is a large want. Pause before you save it.`}</Txt>
              <Txt size={14} color={KIND_COLOR.giving.ink} style={{ marginTop: 10, lineHeight: 20 }}>{`“${VERSES.countCost.text}” ${VERSES.countCost.ref}`}</Txt>
              <View style={{ gap: 6, marginTop: 10 }}>
                {COST_QUESTIONS.map((q) => (
                  <Txt key={q} size={15}>{`•  ${q}`}</Txt>
                ))}
              </View>
              <View style={{ marginTop: 16 }}>
                <StepFooter onBack={() => goBack()} onNext={() => save(true)} nextLabel="Save anyway" busy={busy} />
              </View>
            </View>
          )}

          {error && <Txt size={14} color={V2.over} style={{ textAlign: 'center' }}>{error}</Txt>}
        </View>
      </Screen>

      <Sheet open={dayPicker} onClose={() => setDayPicker(false)} title="Date">
        <ChoiceRow>
          {days.map((d) => (
            <Choice
              key={d}
              label={dayLabel(d)}
              active={date === d}
              onPress={() => {
                setDate(d)
                setDayPicker(false)
              }}
            />
          ))}
        </ChoiceRow>
      </Sheet>
      <Sheet open={accountPicker} onClose={() => setAccountPicker(false)} title="Received in">
        <ChoiceRow>
          <Choice
            label="Not set"
            active={!accountId}
            onPress={() => {
              setAccountId(undefined)
              setAccountPicker(false)
            }}
          />
          {fitting.map((a) => (
            <Choice
              key={a.id}
              label={a.label}
              active={accountId === a.id}
              onPress={() => {
                setAccountId(a.id)
                setAccountPicker(false)
              }}
            />
          ))}
        </ChoiceRow>
      </Sheet>
    </KeyboardAvoidingView>
  )
}

function YesNo({ label, icon: Icon, on, onPress }: { label: string; icon: LucideIcon; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={({ pressed }) => ({ flex: 1, height: 54, borderRadius: 27, overflow: 'hidden', backgroundColor: on ? V2.green : V2.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      {on && <GreenFill radius={27} />}
      <View><Icon size={18} color={on ? V2.onGreen : V2.ink} strokeWidth={2.2} /></View>
      <Txt weight="semibold" size={16} color={on ? V2.onGreen : V2.ink}>{label}</Txt>
    </Pressable>
  )
}

/** Savings plans as white pills, the chosen one green. */
function PlanPicker({ plans, value, onChange, title }: { plans: SavingsPlan[]; value?: string; onChange: (id?: string) => void; title: string }) {
  const open = plans.filter((x) => !x.closed)
  if (open.length === 0) return null
  return (
    <View>
      <StepTitle>{title}</StepTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {open.map((x) => {
          const on = value === x.id
          return (
            <Pressable key={x.id} onPress={() => onChange(on ? undefined : x.id)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, overflow: 'hidden', justifyContent: 'center', backgroundColor: on ? V2.green : V2.card }}>
              {on && <GreenFill radius={22} />}
              <Txt weight={on ? 'semibold' : 'medium'} size={14} color={on ? V2.onGreen : V2.ink}>{x.name}</Txt>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

/** "Your most frequent": one tap adds the same expense again, today. */
function Frequent({ m, onSaved }: { m: ReturnType<typeof useMonth>; onSaved: (text: string) => void }) {
  const plans = useSavingsPlans()
  const [busy, setBusy] = useState(false)
  const chips = useMemo(() => {
    const { last, top } = frequentExpenses(m.expenses, m.categories)
    return [...(last ? [last] : []), ...top.filter((f) => f.key !== last?.key)].slice(0, 6)
  }, [m.expenses, m.categories])
  if (chips.length === 0) return null
  return (
    <View>
      <Txt weight="medium" size={14} color={V2.muted} style={{ marginBottom: 10 }}>Your most frequent</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20 }} contentInset={{ left: 20, right: 20 }}>
        <View style={{ width: 12 }} />
        {chips.map((f) => (
          <Pressable
            key={f.key}
            disabled={busy}
            onPress={async () => {
              setBusy(true)
              try {
                const x = f.template
                const planStillThere = x.savingsPlanId && (plans ?? []).some((pl) => pl.id === x.savingsPlanId)
                await expenseRepo.add({ amount: x.amount, categoryId: x.categoryId, type: x.type, paymentMethod: x.paymentMethod, accountId: x.accountId, notes: x.notes, date: format(new Date(), 'yyyy-MM-dd'), pleasesGod: x.pleasesGod, savingsPlanId: planStillThere ? x.savingsPlanId : undefined })
                onSaved(`Added ${formatCurrency(x.amount)} · ${f.label}`)
                goBack()
              } catch {
                onSaved('Could not add it. Please try again.')
              } finally {
                setBusy(false)
              }
            }}
            accessibilityRole="button"
            accessibilityLabel={`Add ${formatCurrency(f.amount)} ${f.label} again, today`}
            style={({ pressed }) => ({ height: 54, paddingLeft: 12, paddingRight: 16, borderRadius: 27, backgroundColor: V2.card, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: busy ? 0.6 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}
          >
            <CatIcon category={m.byId.get(f.template.categoryId)} color={V2.ink} />
            <View>
              <Txt weight="medium" size={14} numberOfLines={1}>{f.label}</Txt>
              <Txt size={13} color={V2.muted} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(f.amount)}</Txt>
            </View>
          </Pressable>
        ))}
        <View style={{ width: 12 }} />
      </ScrollView>
    </View>
  )
}

/** "Where did it go?": a card per group with its budget, opening to the kinds below it; or the order to drag. */
function CategoryCards({ categories: saved, byId: savedById, value, onPick, lines, amount }: { categories: Category[]; byId: Map<string, Category>; value?: string; onPick: (c: Category) => void; lines: Map<string, BudgetLine>; amount: number }) {
  // Ones made here show at once, without waiting for the saved list to catch up.
  const [made, setMade] = useState<Category[]>([])
  const categories = useMemo(() => [...saved, ...made.filter((c) => !savedById.has(c.id))], [saved, savedById, made])
  const byId = useMemo(() => new Map([...savedById, ...categories.map((c) => [c.id, c] as const)]), [savedById, categories])
  const tree = useMemo(() => buildTree(categories), [categories])
  const [query, setQuery] = useState('')
  const [ordering, setOrdering] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  /** Making a new one without leaving the expense: a category, or a sub-category inside `under`. */
  const [adding, setAdding] = useState<{ under?: Category } | null>(null)
  const chosen = value ? byId.get(value) : undefined
  const effectiveOpen = openId ?? chosen?.parentId ?? null

  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const hit = (s: string) => tokens.every((tk) => s.toLowerCase().includes(tk))
  const visible = tokens.length
    ? tree.flatMap((n) => {
        const parentHit = hit(n.category.name)
        const kids = n.children.filter((c) => hit(`${c.name} ${n.category.name}`))
        return parentHit || kids.length ? [{ ...n, shown: parentHit ? n.children : kids, parentHit }] : []
      })
    : tree.map((n) => ({ ...n, shown: n.children, parentHit: true }))

  return (
    <View>
      <StepTitle
        right={
          <Pressable onPress={() => {
            setOrdering(!ordering)
            setQuery('')
          }} accessibilityRole="button" style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Txt weight="medium" size={14} color={V2.muted}>{ordering ? 'Done' : 'Edit order'}</Txt>
            <ChevronRight size={16} color={V2.muted} />
          </Pressable>
        }
      >
        Where did it go?
      </StepTitle>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, paddingHorizontal: 18, borderRadius: 25, backgroundColor: V2.card, marginBottom: 12 }}>
        <Search size={18} color={V2.muted} />
        <TextInput value={query} onChangeText={setQuery} editable={!ordering} placeholder="Search categories" placeholderTextColor={ink('#6F7A73')} accessibilityLabel="Search categories" autoCorrect={false} style={[NO_OUTLINE, { flex: 1, fontFamily: FONT.regular, fontSize: 15, color: V2.ink, height: 50 }]} />
        {!!query && (
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10}>
            <X size={16} color={V2.muted} />
          </Pressable>
        )}
      </View>

      {ordering ? (
        <View style={{ backgroundColor: V2.card, borderRadius: 22, paddingVertical: 6, boxShadow: V2.shadow }}>
          <DragList
            items={tree}
            keyOf={(n) => n.category.id}
            onReorder={(next) => categoryRepo.reorder(next.map((n) => n.category.id)).catch(() => undefined)}
            renderItem={(n, handle) => (
              <View style={{ height: 50, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: V2.card }}>
                <CatIcon category={n.category} color={V2.ink} />
                <Txt weight="medium" size={16} numberOfLines={1} style={{ flex: 1 }}>{n.category.name}</Txt>
                <View {...handle} accessibilityLabel={`Drag ${n.category.name} to reorder`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12, cursor: 'grab' } as never}>
                  <GripVertical size={18} color={V2.muted} />
                </View>
              </View>
            )}
          />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {tokens.length > 0 && visible.length === 0 && (
            <View style={{ borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: V2.dashed, paddingHorizontal: 16, paddingVertical: 22, alignItems: 'center', gap: 12 }}>
              <Txt size={14} color={V2.muted} style={{ textAlign: 'center' }}>{`No category matches “${query.trim()}”.`}</Txt>
              <Pressable onPress={() => setAdding({})} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 22, backgroundColor: V2.green, justifyContent: 'center' }}>
                <Txt weight="semibold" size={14} color={V2.onGreen}>{`Create “${query.trim()}”`}</Txt>
              </Pressable>
            </View>
          )}
          {visible.map(({ category: c, children, shown, parentHit }) => {
            const line = lines.get(c.id)
            const hasKids = children.length > 0
            const isOpen = tokens.length ? hasKids : effectiveOpen === c.id
            const chosenKid = children.find((k) => k.id === value)
            const selected = value === c.id || !!chosenKid
            const kind = KIND_COLOR[categoryKind(c, byId)]
            return (
              <View key={c.id} style={{ borderRadius: 22, backgroundColor: selected ? V2.green : V2.card, boxShadow: selected ? undefined : V2.shadow }}>
                <Pressable
                  onPress={() => (hasKids ? !tokens.length && setOpenId(isOpen ? '' : c.id) : onPick(c))}
                  accessibilityRole="button"
                  accessibilityState={hasKids ? { expanded: isOpen } : { selected }}
                  style={{ paddingHorizontal: 18, paddingVertical: 14 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? V2.greenDeep : kind.tint }}>
                      <CatIcon category={c} color={selected ? V2.onGreen : kind.ink} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt weight="semibold" size={16} color={selected ? V2.onGreen : V2.ink}>{c.name}</Txt>
                      {chosenKid && <Txt size={13} color={V2.greenPale} numberOfLines={1}>{chosenKid.name}</Txt>}
                    </View>
                    {line && <LeftText line={line} selected={selected} />}
                    {hasKids && <ChevronDown size={18} color={selected ? V2.onGreen : V2.muted} style={{ transform: [{ scaleY: isOpen ? -1 : 1 }] }} />}
                  </View>
                  {line && <CardBar line={line} amount={amount} selected={selected} />}
                </Pressable>
                {/* A group with nothing inside it yet still offers to add the first sub-category, once you pick it. */}
                {!hasKids && !tokens.length && value === c.id && (
                  <View style={{ paddingHorizontal: 18, paddingBottom: 16, marginTop: -4, flexDirection: 'row' }}>
                    <AddKindChip dark group={c.name} onPress={() => setAdding({ under: c })} />
                  </View>
                )}
                {hasKids && isOpen && (
                  <View style={{ paddingHorizontal: 18, paddingBottom: 16, marginTop: -4 }}>
                    <Txt weight="medium" size={14} color={selected ? V2.greenPale : V2.muted} style={{ marginBottom: 10 }}>What kind?</Txt>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {shown.map((k) => (
                        <KindChip key={k.id} on={value === k.id} dark={selected} onPress={() => onPick(k)} label={k.name} category={k} />
                      ))}
                      {parentHit && <KindChip on={value === c.id} dark={selected} onPress={() => onPick(c)} label="General" />}
                      <AddKindChip dark={selected} group={c.name} onPress={() => setAdding({ under: c })} />
                    </View>
                  </View>
                )}
              </View>
            )
          })}
          {!tokens.length && (
            <Pressable onPress={() => setAdding({})} accessibilityRole="button" style={{ height: 56, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: V2.dashed, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Plus size={18} color={V2.ink} />
              <Txt weight="semibold" size={15}>New category</Txt>
            </Pressable>
          )}
        </View>
      )}
      {adding && (
        <CategoryForm
          under={adding.under}
          tops={tree.map((n) => n.category)}
          defaultName={adding.under ? '' : query.trim()}
          onClose={() => setAdding(null)}
          onSaved={(c) => {
            setQuery('')
            setMade((x) => [...x, c])
            setOpenId(c.parentId ?? null)
            onPick(c)
          }}
        />
      )}
    </View>
  )
}

/** The dashed pill after the choices: makes a new sub-category without leaving the expense. */
function AddKindChip({ dark, group, onPress }: { dark: boolean; group: string; onPress: () => void }) {
  const fg = dark ? V2.onGreen : V2.ink
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Add sub-category to ${group}`} style={({ pressed }) => ({ height: 44, paddingHorizontal: 15, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: dark ? '#A9CDB9' : fill('#AEBBB3'), flexDirection: 'row', alignItems: 'center', gap: 7, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <Plus size={17} color={fg} />
      <Txt weight="medium" size={14} color={fg}>Add sub-category</Txt>
    </Pressable>
  )
}

function KindChip({ on, dark, onPress, label, category }: { on: boolean; dark: boolean; onPress: () => void; label: string; category?: Category }) {
  const fg = on ? V2.ink : dark ? V2.onGreen : V2.ink
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={({ pressed }) => ({ height: 44, paddingHorizontal: 15, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: on ? V2.card : dark ? V2.greenDeep : V2.chip, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      {category && <CatIcon category={category} size={17} color={fg} />}
      <Txt weight="medium" size={14} color={fg}>{label}</Txt>
    </Pressable>
  )
}

function LeftText({ line, selected }: { line: BudgetLine; selected: boolean }) {
  const over = line.remaining < 0
  const color = selected ? (over ? '#FFD2C8' : '#FDE6BC') : over ? V2.over : line.status === 'warning' ? V2.closeText : V2.ink
  return <Txt weight="semibold" size={14} color={color}>{over ? `${formatCurrency(-line.remaining)} over` : `${formatCurrency(line.remaining)} left`}</Txt>
}

function CardBar({ line, amount, selected }: { line: BudgetLine; amount: number; selected: boolean }) {
  const used = Math.min(100, line.limit > 0 ? (line.spent / line.limit) * 100 : 100)
  const after = line.remaining - amount
  const fill = selected ? V2.onGreen : line.remaining < 0 ? V2.over : line.status === 'warning' ? V2.close : V2.green
  const sub = selected ? V2.greenPale : V2.muted
  return (
    <View style={{ marginTop: 12 }}>
      <View accessibilityRole="image" accessibilityLabel={`${Math.round(used)} percent of the limit used`} style={{ flexDirection: 'row', gap: 3, height: 8, marginVertical: 5 }}>
        <View style={{ width: `${used}%`, minWidth: 8, borderRadius: 4, backgroundColor: fill }} />
        {used < 100 && <View style={{ flex: 1, borderRadius: 4, backgroundColor: selected ? '#5E9A7C' : V2.track }} />}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <Txt size={13} color={sub}>{`${formatCurrency(line.spent)} of ${formatCurrency(line.limit)}`}</Txt>
        <Txt size={13} color={sub} style={{ textAlign: 'right', flexShrink: 1 }}>{after >= 0 ? `${formatCurrency(after)} left after this` : `${formatCurrency(-after)} over after this`}</Txt>
      </View>
    </View>
  )
}
