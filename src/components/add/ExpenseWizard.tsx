import type { ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import clsx from 'clsx'
import { format, parseISO } from 'date-fns'
import { Gift, HandHeart, Home, Mic, PiggyBank, Receipt, Sparkles, type LucideIcon } from 'lucide-react'
import { AmountInput } from './AmountInput'
import { CategoryPicker } from './CategoryPicker'
import { PaymentMethodPicker } from './PaymentMethodPicker'
import { PaymentAccountPicker } from './PaymentAccountPicker'
import { SavingsPlanPicker } from '../savings/SavingsPlanPicker'
import { lastAccountFor, rememberAccount, usualAccountFor } from '../../lib/lastAccount'
import { SuccessAnimation, type Reflection } from './SuccessAnimation'
import { showUndo } from '../../lib/toast'
import { QuickRepeat } from './QuickRepeat'
import { suggestFromNote } from '../../lib/suggest'
import { CountTheCostSheet } from './CountTheCostSheet'
import { SpeakExpense } from './SpeakExpense'
import { PleasesGodPicker } from './PleasesGodPicker'
import type { AddExpensePreset } from './AddExpenseScreen'
import { RulerSlider } from './RulerSlider'
import { DateField, FieldLabel, StepFooter, StepHeader, StepTitle, V2_FIELD } from './WizardChrome'
import { KIND_COLOR } from '../../lib/kinds'
import {
  useEffectiveBudgets,
  useCategories,
  useExpenses,
  usePaymentAccounts,
  useSavingsPlans,
  useSettings,
} from '../../hooks/useLiveData'
import { expenseRepo } from '../../db/repository'
import { budgetProgress } from '../../lib/budgets'
import { categoryPath, parentMap, suggestedType } from '../../lib/categoryTree'
import { reimbursableIds } from '../../lib/reimbursement'
import { formatCurrency } from '../../lib/currency'
import { useBack } from '../../lib/backStack'
import {
  EXPENSE_TYPE_LABELS,
  PAYMENT_METHOD_ACCOUNT_TYPE,
  PAYMENT_METHOD_LABELS,
  type ExpenseType,
  type PaymentMethod,
} from '../../types'

const STEPS = ['Amount', 'Category', 'Type', 'Payment'] as const

const TYPE_CARDS: { value: ExpenseType; icon: LucideIcon; blurb: string }[] = [
  { value: 'need', icon: Home, blurb: 'Essentials like rent, food, bills and fuel' },
  { value: 'want', icon: Gift, blurb: 'Nice to have, but not essential' },
  { value: 'savings', icon: PiggyBank, blurb: 'Money set aside for the future' },
  { value: 'giving', icon: HandHeart, blurb: 'Tithe, offerings and helping others' },
]


interface ExpenseWizardProps {
  onDone: () => void
  onCancel: () => void
  preset?: AddExpensePreset
  /** The Expense / Income switch, shown at the top of the first step. */
  modeSwitch?: ReactNode
}

/** Adds an expense one question at a time: amount, category, type, then payment. */
export function ExpenseWizard({ onDone, onCancel, preset, modeSwitch }: ExpenseWizardProps) {
  const categories = useCategories()
  const accounts = usePaymentAccounts()
  const savingsPlans = useSavingsPlans()
  const settings = useSettings()
  const expenses = useExpenses()

  const amountRef = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState(1)
  const [amount, setAmount] = useState(preset?.amount ?? '')
  const [notes, setNotes] = useState('')
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  // The limits that apply in the month of the expense being added.
  const budgets = useEffectiveBudgets(parseISO(date))
  const [categoryId, setCategoryId] = useState<string | null>(preset?.categoryId ?? null)
  const [type, setType] = useState<ExpenseType | null>(preset?.type ?? null)
  // Once you choose a type yourself, picking another category no longer changes it.
  const [typeTouched, setTypeTouched] = useState(!!preset?.type)
  // Giving to God obviously pleases Him; everything else you answer yourself.
  const [pleasesGod, setPleasesGod] = useState<boolean | null>(preset?.type === 'giving' ? true : null)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi')
  const [accountId, setAccountId] = useState<string | null>(null)
  const [savingsPlanId, setSavingsPlanId] = useState<string | null>(() => lastAccountFor('savings_plan'))
  const [saving, setSaving] = useState(false)
  const [showSuccess, setShowSuccess] = useState(false)
  const [reflection, setReflection] = useState<Reflection | undefined>()
  const [pausing, setPausing] = useState(false)
  const [speaking, setSpeaking] = useState(false)

  const numericAmount = parseFloat(amount) || 0
  const accountType = PAYMENT_METHOD_ACCOUNT_TYPE[paymentMethod]
  const category = categories?.find((c) => c.id === categoryId)
  const categoryById = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  const reimbursable = useMemo(() => reimbursableIds(categories ?? []), [categories])
  const suggested = suggestedType(category, categoryById)

  const defaultAccount = (method: PaymentMethod) => usualAccountFor(method, accounts ?? [], expenses ?? [])

  const isFirstRender = useRef(true)
  const keepAccount = useRef(false)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    if (keepAccount.current) {
      keepAccount.current = false
      return
    }
    // A different payment method means any picked card/account may no longer apply; start from the one you use most.
    setAccountId(defaultAccount(paymentMethod))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentMethod])

  // Once the accounts have loaded, start with the one used last for this payment method.
  useEffect(() => {
    const usual = defaultAccount(paymentMethod)
    if (usual) setAccountId((cur) => cur ?? usual)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts, expenses])

  // Budget progress for the month of the expense being added.
  const budgetLines = useMemo(() => {
    if (!budgets || !expenses) return new Map()
    const progress = budgetProgress(budgets, expenses, parseISO(date), {
      parents: parentMap(categories ?? []),
      reimbursable,
    })
    return new Map(progress.categories.map((l) => [l.categoryId!, l]))
  }, [budgets, expenses, date, categories, reimbursable])

  // A guess from your history while you type the note: category, type, how you paid and the bank.
  const suggestion = useMemo(() => suggestFromNote(notes, expenses ?? []), [notes, expenses])
  const suggestedCategory = suggestion ? categoryById.get(suggestion.categoryId) : undefined
  const suggestedAccount = suggestion?.accountId ? (accounts ?? []).find((a) => a.id === suggestion.accountId) : undefined

  function applySuggestion() {
    if (!suggestion || !suggestedCategory) return
    setCategoryId(suggestion.categoryId)
    setType(suggestion.type)
    setTypeTouched(true)
    setPleasesGod(suggestion.pleasesGod ?? (suggestion.type === 'giving' ? true : null))
    if (suggestion.savingsPlanId) setSavingsPlanId(suggestion.savingsPlanId)
    if (suggestion.paymentMethod !== paymentMethod) keepAccount.current = true
    setPaymentMethod(suggestion.paymentMethod)
    setAccountId(suggestion.accountId ?? null)
    // With an amount and an answer to "is this necessary", everything is filled in: go straight to the last step.
    if (numericAmount > 0 && (suggestion.pleasesGod !== undefined || suggestion.type === 'giving')) go(3)
    else if (numericAmount > 0) go(1)
  }

  const valid = [numericAmount > 0 && !!date, !!categoryId && pleasesGod !== null, !!type, true][step]

  function go(next: number) {
    setDirection(next > step ? 1 : -1)
    setStep(next)
  }

  // Until the saved plan has loaded, use the default so a fast save can't skip the pause.
  const pauseThreshold = settings?.pauseThreshold ?? 2000

  async function handleSave(skipPause = false) {
    if (saving || !categoryId || !type || numericAmount <= 0) return
    if (!skipPause && type === 'want' && pauseThreshold > 0 && numericAmount >= pauseThreshold) {
      setPausing(true)
      return
    }
    setPausing(false)
    setSaving(true)
    const saved = await expenseRepo.add({
      amount: numericAmount,
      categoryId,
      type,
      paymentMethod,
      accountId: accountId ?? undefined,
      notes: notes.trim() || undefined,
      date,
      pleasesGod: pleasesGod ?? undefined,
      savingsPlanId: type === 'savings' && savingsPlans?.some((p) => p.id === savingsPlanId) ? savingsPlanId ?? undefined : undefined,
    })
    showUndo(`Saved ${formatCurrency(numericAmount)}${notes.trim() ? ` · ${notes.trim()}` : category ? ` · ${category.name}` : ''}`, () => expenseRepo.remove(saved.id))
    rememberAccount(paymentMethod, accountId)
    if (type === 'savings') rememberAccount('savings_plan', savingsPlanId)
    // What to say now: encouragement when it was necessary, a gentle nudge when it was not.
    if (pleasesGod !== null && type) {
      const plan = type === 'savings' ? savingsPlans?.find((p) => p.id === savingsPlanId) : undefined
      const before = plan ? plan.opening + (expenses ?? []).filter((e) => e.savingsPlanId === plan.id).reduce((s, e) => s + e.amount, 0) : 0
      const target = (savingsPlans ?? []).filter((p) => !p.closed && p.target).sort((a, b) => (b.monthly ?? 0) - (a.monthly ?? 0))[0]
      const targetSaved = target ? target.opening + (expenses ?? []).filter((e) => e.savingsPlanId === target.id).reduce((s, e) => s + e.amount, 0) : 0
      setReflection({
        pleasesGod,
        type,
        plan: plan ? { name: plan.name, saved: before + numericAmount, target: plan.target } : undefined,
        couldHaveSaved:
          !pleasesGod && target
            ? { name: target.name, pctAfter: target.target ? Math.min(100, Math.round(((targetSaved + numericAmount) / target.target) * 100)) : undefined }
            : undefined,
      })
      setShowSuccess(true)
      return
    }
    setShowSuccess(true)
    setTimeout(onDone, 900)
  }

  // Back on the phone: the step before, then out (App.tsx closes the page itself).
  const previous = () => go(step - 1)
  useBack(step > 0 && !showSuccess, previous)
  useBack(step > 1 && !showSuccess, previous)
  useBack(step > 2 && !showSuccess, previous)
  useBack(pausing, () => setPausing(false))

  const isLast = step === STEPS.length - 1
  const kindOf = (t: ExpenseType) => KIND_COLOR[t]
  const reduce = useReducedMotion()

  return (
    <div
      className="flex flex-col h-[calc(100%+var(--topbar-h))] -mt-[var(--topbar-h)] pt-[var(--topbar-h)] touch-pan-y bg-bg"
      onClick={(e) => {
        // iPhone only opens the keyboard from a real tap, so a tap on empty space starts typing.
        if (step === 0 && !(e.target as HTMLElement).closest('input, button, label, a, [role=slider]')) {
          amountRef.current?.focus()
        }
      }}
    >
      <div className="px-5 pt-3">
        <StepHeader title={STEPS[step]} step={step} total={STEPS.length} onClose={onCancel} />
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden px-5 pt-[22px] pb-6">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            variants={{
              enter: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * 8, filter: 'blur(3px)' }),
              center: { opacity: 1, x: 0, filter: 'blur(0px)' },
              exit: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * -8, filter: 'blur(3px)' }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            {step === 0 && (
              <div className="flex flex-col gap-[22px]">
                {modeSwitch}
                <div className="flex flex-col items-center gap-3.5 pt-[18px] pb-2.5">
                  <RulerSlider value={numericAmount} onChange={(v) => setAmount(v ? String(v) : '')} />
                  <AmountInput value={amount} onChange={setAmount} inputRef={amountRef} />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    // The keyboard goes first, so the sheet opens at its full height.
                    amountRef.current?.blur()
                    setSpeaking(true)
                  }}
                  className="self-center h-12 pl-4 pr-5 rounded-full bg-[#E3EFE8] text-primary text-[15px] font-semibold flex items-center gap-2.5 active:scale-95 transition-transform"
                >
                  <Mic size={19} /> Say it instead
                </button>
                <QuickRepeat onSaved={onDone} />
                <div className="flex flex-col gap-4">
                  <div>
                    <FieldLabel htmlFor="exp-date">Date</FieldLabel>
                    <DateField id="exp-date" value={date} onChange={setDate} />
                  </div>
                  <div>
                    <FieldLabel htmlFor="exp-note">Note</FieldLabel>
                    <input
                      id="exp-note"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && valid && go(1)}
                      placeholder="Add a note"
                      enterKeyHint="next"
                      className={V2_FIELD}
                    />
                    {suggestion && suggestedCategory && (
                      <button
                        type="button"
                        onClick={applySuggestion}
                        className="mt-2.5 w-full min-h-[56px] rounded-[18px] bg-[#E3EFE8] px-4 py-2.5 flex items-center gap-3 text-left"
                      >
                        <Sparkles size={18} className="text-primary shrink-0" />
                        <span className="flex-1 min-w-0">
                          <span className="block text-white text-[14px] font-semibold [overflow-wrap:break-word]">
                            {suggestedCategory.name} · {PAYMENT_METHOD_LABELS[suggestion.paymentMethod]}
                            {suggestedAccount ? ` · ${suggestedAccount.label}` : ''}
                          </span>
                          <span className="block text-secondary text-[13px]">
                            From {suggestion.count} earlier {suggestion.count === 1 ? 'expense' : 'expenses'}. Tap to fill it in.
                          </span>
                        </span>
                        <span className="text-primary text-[14px] font-semibold shrink-0">Use</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {step === 1 && categories && (
              <div className="flex flex-col gap-[26px]">
                <PleasesGodPicker value={pleasesGod} onChange={setPleasesGod} amount={numericAmount} />
                <div>
                  <CategoryPicker
                    variant="cards"
                    categories={categories}
                    value={categoryId}
                    budgetLines={budgetLines}
                    amount={numericAmount}
                    onChange={(id, created) => {
                      setCategoryId(id)
                      // Suggest the usual type for this category, unless you already chose one.
                      const sug = suggestedType(created ?? categoryById.get(id), categoryById)
                      if (sug && !typeTouched) setType(sug)
                    }}
                  />
                  {categoryId && suggested === 'savings' && (
                    <div className="mt-6">
                      <StepTitle>Which savings plan is this for?</StepTitle>
                      <SavingsPlanPicker value={savingsPlanId} onChange={setSavingsPlanId} showProgress />
                    </div>
                  )}
                </div>
              </div>
            )}

            {step === 2 && (
              <>
                <h2 className="text-[22px] font-semibold text-white leading-tight tracking-[-0.02em]">What was this spending?</h2>
                <p className="text-secondary text-[15px] mt-1.5 mb-5">
                  {suggested && category ? `We picked the usual one for ${category.name}.` : 'Pick the one that fits best.'}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {TYPE_CARDS.map(({ value, icon: Icon, blurb }) => {
                    // The usual type is picked for you but only outlined; it turns green once you tap a card.
                    const selected = type === value && typeTouched
                    const preset = type === value && !typeTouched
                    const k = kindOf(value)
                    const isSuggested = suggested === value
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setType(value)
                          setTypeTouched(true)
                          go(3)
                        }}
                        className={clsx(
                          'relative rounded-[22px] p-4 pb-5 text-left min-h-[168px] flex flex-col transition-colors active:scale-[0.98]',
                          selected ? 'bg-[#317352] text-[#fff]' : 'bg-[#fff] text-white shadow-[0_1px_3px_rgba(31,45,39,0.05)]',
                        )}
                        style={preset ? { boxShadow: `inset 0 0 0 2px ${k.ink}` } : undefined}
                      >
                        {isSuggested && (
                          <span className="absolute top-3 right-3.5 text-[13px] font-semibold" style={{ color: selected ? '#FDE6BC' : k.ink }}>
                            Suggested
                          </span>
                        )}
                        <span
                          className="w-[46px] h-[46px] rounded-full flex items-center justify-center"
                          style={selected ? { background: '#24573F', color: '#fff' } : { background: k.tint, color: k.ink }}
                        >
                          <Icon size={21} />
                        </span>
                        <span className="font-semibold text-[19px] mt-4 leading-tight">{EXPENSE_TYPE_LABELS[value]}</span>
                        <span className={clsx('text-[14px] leading-snug mt-1', selected ? 'text-[#E6F2EB]' : 'text-secondary')}>{blurb}</span>
                      </button>
                    )
                  })}
                </div>
              </>
            )}

            {step === 3 && (
              <div className="flex flex-col gap-6">
                <div className="text-center">
                  <p className="text-[60px] font-semibold leading-none tracking-[-0.05em] tabular-nums text-white [overflow-wrap:anywhere]">{formatCurrency(numericAmount)}</p>
                  <p className="text-secondary text-[15px] mt-3 [overflow-wrap:break-word]">
                    {[category ? categoryPath(category, categoryById) : null, format(parseISO(date), 'd MMM yyyy')].filter(Boolean).join(', ')}
                  </p>
                  {categoryId && reimbursable.has(categoryId) && (
                    <span className="inline-flex items-center gap-1.5 mt-3 rounded-full px-3 h-8 text-[13px] font-semibold" style={{ background: KIND_COLOR.record.tint, color: KIND_COLOR.record.ink }}>
                      <Receipt size={14} /> Tracked for reimbursement
                    </span>
                  )}
                </div>

                {type === 'savings' && (
                  <div>
                    <StepTitle>Which savings plan?</StepTitle>
                    <SavingsPlanPicker value={savingsPlanId} onChange={setSavingsPlanId} />
                  </div>
                )}

                <div>
                  <StepTitle>How did you pay?</StepTitle>
                  <PaymentMethodPicker big value={paymentMethod} onChange={setPaymentMethod} />
                </div>

                {accountType && accounts && (
                  <div>
                    <StepTitle>
                      {accountType === 'credit_card' ? 'Which credit card?' : accountType === 'debit_card' ? 'Which debit card or account?' : paymentMethod === 'upi' ? 'Which bank is this UPI from?' : 'Which bank account?'}
                    </StepTitle>
                    <PaymentAccountPicker accounts={accounts} big accountType={accountType} value={accountId} onChange={setAccountId} />
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <StepFooter
        onBack={step > 0 ? () => go(step - 1) : undefined}
        onNext={() => (isLast ? handleSave() : go(step + 1))}
        nextLabel={isLast ? 'Save expense' : 'Next'}
        disabled={!valid}
        busy={saving}
      />

      <SpeakExpense open={speaking} onClose={() => setSpeaking(false)} onSaved={onDone} />

      {pausing && (
        <CountTheCostSheet
          amount={numericAmount}
          onProceed={() => handleSave(true)}
          onCancel={() => setPausing(false)}
        />
      )}

      <AnimatePresence>{showSuccess && <SuccessAnimation amount={numericAmount} reflection={reflection} onContinue={onDone} />}</AnimatePresence>
    </div>
  )
}
