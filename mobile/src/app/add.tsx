import { useMemo, useState, type ReactNode } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { format, parseISO, subDays } from 'date-fns'
import { ArrowDownLeft, ArrowUpRight, CalendarDays, Check, ChevronLeft, Lightbulb, Trash2, X, type LucideIcon } from 'lucide-react-native'
import { expenseRepo, incomeRepo } from '@shared/db/repository'
import { useEffectiveBudgets, useIncomes, usePaymentAccounts, useSavingsPlans } from '@shared/hooks/useLiveData'
import { budgetProgress } from '@shared/lib/budgets'
import { parentMap, suggestedType } from '@shared/lib/categoryTree'
import { formatCurrency, getCurrency } from '@shared/lib/currency'
import { lastAccountFor, mostUsedAccountFor, rememberAccount } from '@shared/lib/lastAccount'
import { PAYMENT_METHOD_ICONS, PAYMENT_METHODS } from '@shared/lib/paymentIcons'
import { reimbursableIds } from '@shared/lib/reimbursement'
import { VERSES } from '@shared/lib/scripture'
import { suggestFromNote } from '@shared/lib/suggest'
import { PAYMENT_METHOD_ACCOUNT_TYPE, PAYMENT_METHOD_LABELS, type Category, type ExpenseType, type Income, type PaymentAccount, type PaymentMethod, type SavingsPlan } from '@shared/types'
import { Button, Card, IconChip, NO_OUTLINE, Screen, Txt } from '@/components/ui'
import { Choice, ChoiceRow, Input, Segmented, Sheet, confirm, errorText, goBack, toAmount } from '@/components/kit'
import { CategoryBadge } from '@/components/rows'
import { QuickRepeat } from '@/components/home'
import { useMonth } from '@/lib/month'
import { FONT, RADIUS, useTheme } from '@/theme'
import { openSection } from '@/components/section'

const TYPES: { value: ExpenseType; label: string; hint: string }[] = [
  { value: 'need', label: 'Need', hint: 'Food, rent, bills, travel to work' },
  { value: 'want', label: 'Want', hint: 'Nice to have; could wait' },
  { value: 'savings', label: 'Savings', hint: 'Put aside for later' },
  { value: 'giving', label: 'Giving', hint: 'Tithe, offerings, helping others' },
]
const STEPS = ['Amount', 'Category', 'Type', 'Paid with'] as const
const COST_QUESTIONS = ['Is this a need, or a want?', 'Have I prayed about it?', 'Can I pay for it without debt?', 'Could I wait a few days?']
const INCOME_SOURCES = ['Salary', 'Business', 'Gift', 'Interest', 'Other']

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
  const t = useTheme()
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
  const [source, setSource] = useState(editingIncome?.source ?? 'Salary')
  const [pausing, setPausing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const value = toAmount(amount)
  const byId = m.byId
  const category = categoryId ? byId.get(categoryId) : undefined
  const tops = useMemo(() => m.categories.filter((c) => !c.parentId && !c.archived).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)), [m.categories])
  const parentId = category?.parentId ?? category?.id
  const children = useMemo(() => (parentId ? m.categories.filter((c) => c.parentId === parentId && !c.archived) : []), [m.categories, parentId])

  // Accounts that fit how you paid: banks for UPI and transfers, cards for cards; banks for income.
  const accountType = kind === 'income' ? 'bank_account' : PAYMENT_METHOD_ACCOUNT_TYPE[method]
  const fitting = useMemo(() => accounts.filter((a) => accountType && (a.type === accountType || (accountType === 'debit_card' && a.type === 'bank_account'))), [accounts, accountType])

  function pickMethod(next: PaymentMethod) {
    setMethod(next)
    setAccountId(usualAccount(next))
  }

  function pickCategory(c: Category) {
    setCategoryId(c.id)
    const s = suggestedType(c, byId)
    if (s && !typeTouched) setType(s)
  }

  // What is left in the picked category's budget this month, after this expense.
  const editingId = editing?.id
  const budgets = useEffectiveBudgets(parseISO(date))
  // (No manual memo: the React Compiler memoizes this.)
  const budgetLine = (() => {
    if (!budgets || !categoryId) return undefined
    const others = m.expenses.filter((e) => e.id !== editingId)
    const progress = budgetProgress(budgets, others, parseISO(date), { parents: parentMap(m.categories), reimbursable: reimbursableIds(m.categories) })
    const top = byId.get(categoryId)?.parentId ?? categoryId
    return progress.categories.find((l) => l.categoryId === categoryId) ?? progress.categories.find((l) => l.categoryId === top)
  })()
  const leftAfter = budgetLine ? budgetLine.remaining - (value > 0 ? value : 0) : 0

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

  const stepOk = [value > 0 && !!date, !!categoryId && necessary !== undefined, !!type, true]
  const pauseThreshold = m.settings?.pauseThreshold ?? 2000

  async function save(skipPause = false) {
    setError(null)
    if (!(value > 0)) return setError('Enter an amount.')
    if (kind === 'expense') {
      if (!categoryId) return setError('Pick a category.')
      if (necessary === undefined) return setError('Answer: is this expense necessary?')
      if (!type) return setError('Pick a type: need, want, savings or giving.')
      if (!skipPause && !isEdit && type === 'want' && pauseThreshold > 0 && value >= pauseThreshold) return setPausing(true)
    }
    setPausing(false)
    setBusy(true)
    try {
      if (kind === 'income') {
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

  /* ----------------------------------------------------------- sections */

  const days = useMemo(() => {
    const list = Array.from({ length: 14 }, (_, i) => format(subDays(new Date(), i), 'yyyy-MM-dd'))
    return list.includes(date) ? list : [date, ...list]
  }, [date])
  const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd')
  const dayLabel = (d: string) => (d === today ? 'Today' : d === yesterday ? 'Yesterday' : format(parseISO(d), 'EEE d MMM'))

  const amountSection = (
    <View key="amount" style={{ gap: 16 }}>
      <View style={{ alignItems: 'center', marginVertical: 4 }}>
        <Txt size={13} color={t.tertiary}>Amount</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
          <Txt size={34} color={t.tertiary}>{getCurrency().symbol.trim()}</Txt>
          <TextInput
            value={amount}
            onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={t.tertiary}
            autoFocus={!isEdit && !template && !p.amount}
            accessibilityLabel="Amount"
            style={[{ fontFamily: FONT.medium, fontSize: 56, letterSpacing: -2, color: t.text, width: Math.min(300, 16 + Math.max(1, amount.length) * 31), textAlign: 'left', paddingVertical: 0 }, NO_OUTLINE]}
          />
        </View>
      </View>
      {kind === 'expense' && !isEdit && <QuickRepeat expenses={m.expenses} categories={m.categories} byId={m.byId} onSaved={goBack} style={{ marginBottom: 4 }} />}
      <View>
        <Input label="Note" value={note} onChangeText={setNote} placeholder={kind === 'income' ? 'Optional' : 'What was it for? (optional)'} />
        {showSuggestion && (
          <Pressable onPress={applySuggestion} accessibilityRole="button" style={({ pressed }) => ({ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, backgroundColor: t.accentSoft, opacity: pressed ? 0.8 : 1 })}>
            <Lightbulb size={17} color={t.accentInk} />
            <Txt size={13} color={t.accentInk} style={{ flex: 1 }}>
              Like before: <Txt weight="semibold" size={13} color={t.accentInk}>{suggestedCategory!.name} · {TYPES.find((x) => x.value === suggestion!.type)?.label} · {PAYMENT_METHOD_LABELS[suggestion!.paymentMethod]}</Txt>
            </Txt>
            <Txt weight="semibold" size={13} color={t.accentInk}>Use</Txt>
          </Pressable>
        )}
      </View>
      <View style={{ gap: 6 }}>
        <Txt size={13} color={t.secondary}>Date</Txt>
        <DateField value={date} onChange={setDate} days={days} label={dayLabel} />
      </View>
    </View>
  )

  const categorySection = (
    <Card key="category">
      <Txt size={13} color={t.secondary} style={{ marginBottom: 12 }}>Category</Txt>
      <ChoiceRow>
        {tops.map((c) => (
          <Choice key={c.id} label={c.name} active={parentId === c.id} onPress={() => pickCategory(c)} icon={<CategoryBadge category={c} size={28} />} />
        ))}
      </ChoiceRow>
      {children.length > 0 && (
        <View style={{ marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderColor: t.border }}>
          <ChoiceRow>
            {children.map((c) => (
              <Choice key={c.id} label={c.name} active={categoryId === c.id} onPress={() => pickCategory(c)} />
            ))}
          </ChoiceRow>
        </View>
      )}
      {budgetLine && (
        <Txt size={12.5} color={leftAfter < 0 ? t.danger : t.tertiary} style={{ marginTop: 12 }}>
          {leftAfter >= 0
            ? `${formatCurrency(leftAfter)} left of ${formatCurrency(budgetLine.limit)} in this category after this`
            : `This goes ${formatCurrency(-leftAfter)} over the ${formatCurrency(budgetLine.limit)} limit`}
        </Txt>
      )}
      <Txt size={13} color={t.secondary} style={{ marginTop: 20, marginBottom: 10 }}>Is this expense necessary?</Txt>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <YesNo label="Yes" icon={Check} on={necessary === true} color={t.positive} onPress={() => setNecessary(true)} />
        <YesNo label="No" icon={X} on={necessary === false} color={t.danger} onPress={() => setNecessary(false)} />
      </View>
      <Txt size={12} color={t.tertiary} style={{ marginTop: 10, fontStyle: 'italic', lineHeight: 18 }}>“{VERSES.glory.text}” — {VERSES.glory.ref}</Txt>
    </Card>
  )

  const openPlans = plans.filter((x) => !x.closed)
  const typeSection = (
    <Card key="type">
      <Txt size={13} color={t.secondary} style={{ marginBottom: 12 }}>Type</Txt>
      <View style={{ gap: 10 }}>
        {TYPES.map((x) => {
          const on = type === x.value
          return (
            <Pressable
              key={x.value}
              onPress={() => {
                setType(x.value)
                setTypeTouched(true)
                if (x.value === 'giving' && necessary === undefined) setNecessary(true)
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: on ? t[x.value] : t.border, backgroundColor: on ? t[x.value] + '1f' : 'transparent', opacity: pressed ? 0.85 : 1 })}
            >
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: t[x.value] }} />
              <View style={{ flex: 1 }}>
                <Txt weight="semibold" size={15}>{x.label}</Txt>
                <Txt size={12.5} color={t.tertiary}>{x.hint}</Txt>
              </View>
              {on && <Check size={18} color={t[x.value]} />}
            </Pressable>
          )
        })}
      </View>
      {type === 'savings' && openPlans.length > 0 && (
        <View style={{ marginTop: 16 }}>
          <Txt size={13} color={t.secondary} style={{ marginBottom: 10 }}>Into which savings?</Txt>
          <ChoiceRow>
            {openPlans.map((x) => (
              <Choice key={x.id} label={x.name} active={planId === x.id} onPress={() => setPlanId(planId === x.id ? undefined : x.id)} />
            ))}
          </ChoiceRow>
        </View>
      )}
    </Card>
  )

  const accountPicker = accountType ? (
    <View style={{ marginTop: 16 }}>
      <Txt size={13} color={t.secondary} style={{ marginBottom: 10 }}>{kind === 'income' ? 'Into which account?' : accountType === 'credit_card' ? 'Which card?' : 'Which account?'}</Txt>
      {fitting.length === 0 ? (
        <Pressable onPress={() => openSection('accounts')} accessibilityRole="link">
          <Txt size={13} color={t.accentInk}>Add your {accountType === 'credit_card' ? 'card' : 'bank account'} in Accounts →</Txt>
        </Pressable>
      ) : (
        <ChoiceRow>
          {fitting.map((a) => (
            <Choice key={a.id} label={a.last4 ? `${a.label} ••${a.last4}` : a.label} active={accountId === a.id} onPress={() => setAccountId(accountId === a.id ? undefined : a.id)} />
          ))}
        </ChoiceRow>
      )}
    </View>
  ) : null

  const paidSection = (
    <Card key="paid">
      <Txt size={13} color={t.secondary} style={{ marginBottom: 12 }}>How did you pay?</Txt>
      <ChoiceRow>
        {PAYMENT_METHODS.map((pm) => {
          const Icon = PAYMENT_METHOD_ICONS[pm] as unknown as LucideIcon
          return <Choice key={pm} label={PAYMENT_METHOD_LABELS[pm]} active={method === pm} onPress={() => pickMethod(pm)} icon={<View style={{ paddingLeft: 6 }}><Icon size={15} color={method === pm ? t.accentInk : t.secondary} /></View>} />
        })}
      </ChoiceRow>
      {accountPicker}
    </Card>
  )

  const incomeSection = (
    <Card key="income">
      <Input label="Where it came from" value={source} onChangeText={setSource} placeholder="Salary" />
      <View style={{ marginTop: 12 }}>
        <ChoiceRow>
          {INCOME_SOURCES.map((s) => (
            <Choice key={s} label={s} active={source === s} onPress={() => setSource(s)} />
          ))}
        </ChoiceRow>
      </View>
      {accountPicker}
    </Card>
  )

  const sections = [amountSection, categorySection, typeSection, paidSection]
  const wizard = kind === 'expense' && !isEdit
  const lastStep = step === STEPS.length - 1

  let body: ReactNode
  if (kind === 'income') body = [amountSection, incomeSection]
  else if (!wizard) body = sections
  else body = sections[step]

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen bottomSpace={false} maxWidth={560}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 18 }}>
          <IconChip label={wizard && step > 0 ? 'Back' : 'Close'} onPress={() => (wizard && step > 0 ? setStep(step - 1) : goBack())}>
            {wizard && step > 0 ? <ChevronLeft size={20} color={t.text} strokeWidth={1.8} /> : <X size={19} color={t.text} strokeWidth={1.8} />}
          </IconChip>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Txt weight="bold" size={20} style={{ letterSpacing: -0.3 }}>
              {isEdit ? (kind === 'income' ? 'Change income' : 'Change expense') : wizard ? STEPS[step] : kind === 'income' ? 'Add income' : 'Add expense'}
            </Txt>
            {wizard && <Txt size={12} color={t.tertiary}>Step {step + 1} of {STEPS.length}</Txt>}
          </View>
          <View style={{ width: 44, alignItems: 'flex-end' }}>
            {isEdit && (
              <IconChip label="Delete" onPress={remove}>
                <Trash2 size={18} color={t.danger} strokeWidth={1.8} />
              </IconChip>
            )}
          </View>
        </View>

        {!isEdit && (
          <View style={{ marginBottom: 18 }}>
            <Segmented
              value={kind}
              onChange={(k) => {
                setKind(k)
                setStep(0)
                setAccountId(undefined)
              }}
              options={[
                { value: 'expense', label: 'Expense', icon: ArrowUpRight },
                { value: 'income', label: 'Income', icon: ArrowDownLeft },
              ]}
            />
          </View>
        )}

        {wizard && (
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 18 }}>
            {STEPS.map((s, i) => (
              <Pressable key={s} onPress={() => (i < step || stepOk.slice(0, i).every(Boolean)) && setStep(i)} accessibilityRole="button" accessibilityLabel={`Step ${i + 1}: ${s}`} hitSlop={10} style={{ flex: 1, paddingVertical: 4 }}>
                <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= step ? t.primary : t.border }} />
              </Pressable>
            ))}
          </View>
        )}

        <View style={{ gap: 16 }}>
          {body}

          {pausing && (
            <Card style={{ borderColor: t.giving }}>
              <Txt weight="semibold" size={19}>Count the cost</Txt>
              <Txt size={14} color={t.secondary} style={{ marginTop: 4 }}>{formatCurrency(value)} is a large want. Pause before you save it.</Txt>
              <Txt size={14} color={t.giving} style={{ marginTop: 10, fontStyle: 'italic', lineHeight: 20 }}>“{VERSES.countCost.text}” — {VERSES.countCost.ref}</Txt>
              <View style={{ gap: 6, marginTop: 10 }}>
                {COST_QUESTIONS.map((q) => (
                  <Txt key={q} size={15}>
                    <Txt color={t.giving}>•  </Txt>
                    {q}
                  </Txt>
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                <Button variant="secondary" title="Not now" onPress={() => goBack()} style={{ flex: 1 }} />
                <Button title="Save anyway" onPress={() => save(true)} loading={busy} style={{ flex: 1 }} />
              </View>
            </Card>
          )}

          {error && <Txt size={14} color={t.danger} style={{ textAlign: 'center' }}>{error}</Txt>}

          {!pausing &&
            (wizard && !lastStep ? (
              <Button variant="gradient" title="Next" disabled={!stepOk[step]} onPress={() => setStep(step + 1)} />
            ) : (
              <Button variant="gradient" title={isEdit ? 'Save changes' : kind === 'income' ? 'Save income' : 'Save expense'} onPress={() => save()} loading={busy} icon={<Check size={18} color={t.onPrimary} />} />
            ))}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}

function YesNo({ label, icon: Icon, on, color, onPress }: { label: string; icon: LucideIcon; on: boolean; color: string; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={({ pressed }) => ({ flex: 1, height: 52, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: on ? color : t.border, backgroundColor: on ? color + '1c' : 'transparent', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed ? 0.85 : 1 })}>
      <Icon size={18} color={on ? color : t.secondary} strokeWidth={2.2} />
      <Txt weight="semibold" size={15} color={on ? color : t.text}>{label}</Txt>
    </Pressable>
  )
}

/**
 * The date, as on the web: the browser's own date picker in a web browser; on a phone, a field that opens the
 * last two weeks to pick from.
 */
function DateField({ value, onChange, days, label }: { value: string; onChange: (d: string) => void; days: string[]; label: (d: string) => string }) {
  const t = useTheme()
  const [open, setOpen] = useState(false)
  const box = { height: 52, borderRadius: 18, paddingHorizontal: 16, borderWidth: 1, borderColor: t.border, backgroundColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.8)' }
  if (Platform.OS === 'web') {
    return (
      <input
        type="date"
        value={value}
        max={format(new Date(), 'yyyy-MM-dd')}
        aria-label="Date"
        onChange={(e) => e.target.value && onChange(e.target.value)}
        style={{ ...box, paddingLeft: 16, paddingRight: 16, width: '100%', boxSizing: 'border-box', fontFamily: FONT.regular, fontSize: 16, color: t.text, outline: 'none', colorScheme: t.scheme, borderStyle: 'solid' }}
      />
    )
  }
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Date, ${label(value)}`} style={[box, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <Txt size={16}>{format(parseISO(value), 'dd/MM/yyyy')}</Txt>
        <CalendarDays size={18} color={t.secondary} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title="Date">
        <ChoiceRow>
          {days.map((d) => (
            <Choice
              key={d}
              label={label(d)}
              active={value === d}
              onPress={() => {
                onChange(d)
                setOpen(false)
              }}
            />
          ))}
        </ChoiceRow>
      </Sheet>
    </>
  )
}
