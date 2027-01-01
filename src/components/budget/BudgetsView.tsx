import { useMemo, useState } from 'react'
import { endOfMonth, getDate, isSameMonth } from 'date-fns'
import { ChevronRight, Plus } from 'lucide-react'
import { useAllCategories, useBudgetItems, useEffectiveBudgets, useExpenses } from '../../hooks/useLiveData'
import { buildTree, parentMap } from '../../lib/categoryTree'
import { reimbursableIds } from '../../lib/reimbursement'
import { budgetProgress } from '../../lib/budgets'
import { VERSES } from '../../lib/scripture'
import { formatCurrency } from '../../lib/currency'
import { itemsForMonth } from '../../lib/planMonth'
import { formatMonthLabel } from '../../lib/analytics'
import { Btn, Card, DarkCard, H2, Head, HeroBar, KindDisc, PALE, STATUS, ShareBar } from '../insights/v2'
import { Button } from '../ui/button'
import { BottomSheet } from '../ui/BottomSheet'
import { CategoryIcon } from '../ui/CategoryIcon'
import { NewCategorySheet } from '../settings/NewCategorySheet'
import { BudgetItemSheet } from './BudgetItemSheet'
import { CategoryLimitForm } from './CategoryLimitForm'
import { BudgetSpendDetail, type BudgetDetailTarget } from './BudgetSpendDetail'
import type { BudgetItem, Category } from '../../types'
import { ink } from '../../lib/tones'

/** Set, change or remove the monthly limit for one category. */
function LimitSheet({
  category,
  current,
  fromPlan,
  spent,
  onClose,
  onSeeSpending,
}: {
  category: Category | null
  current?: number
  fromPlan: boolean
  spent: number
  onClose: () => void
  onSeeSpending: () => void
}) {
  return (
    <BottomSheet open={!!category} onClose={onClose}>
      {category && (
        <>
          <p className="text-tertiary text-[12px] font-semibold">Monthly limit</p>
          <h2 className="text-white text-[22px] font-bold mt-0.5">{category.name}</h2>
          <p className="text-secondary text-[14px] mt-1 mb-4 tabular-nums">{formatCurrency(spent)} spent this month</p>
          <CategoryLimitForm category={category} current={current} fromPlan={fromPlan} onSaved={onClose} />
          <Button variant="secondary" className="mt-3" onClick={onSeeSpending}>
            See spending
          </Button>
        </>
      )}
    </BottomSheet>
  )
}

/** Budgets: how the month is going overall, the monthly plan, and a limit for any category. */
export function BudgetsView({ month }: { month: Date }) {
  const budgets = useEffectiveBudgets(month)
  const expenses = useExpenses()
  const allCategories = useAllCategories()
  const categories = useMemo(() => (allCategories ?? []).filter((c) => !c.archived), [allCategories])
  const allPlanItems = useBudgetItems()
  // Only the lines that apply in this month: the ones that repeat, plus any made for this month alone.
  const planItems = useMemo(() => itemsForMonth(allPlanItems, month), [allPlanItems, month])
  const [adding, setAdding] = useState(false)
  const [detail, setDetail] = useState<BudgetDetailTarget | null>(null)
  const [limitFor, setLimitFor] = useState<Category | null>(null)
  const [itemSheet, setItemSheet] = useState<{ open: boolean; item: BudgetItem | null }>({ open: false, item: null })

  const planTotal = (planItems ?? []).reduce((sum, i) => sum + i.amount, 0)

  const progress = useMemo(
    () =>
      budgets && expenses
        ? budgetProgress(budgets, expenses, month, {
            parents: parentMap(categories),
            reimbursable: reimbursableIds(categories),
            overallLimit: planTotal,
          })
        : null,
    [budgets, expenses, month, categories, planTotal],
  )
  if (!budgets || !expenses || !allCategories || !progress) return null
  if (detail) return <BudgetSpendDetail target={detail} month={month} onBack={() => setDetail(null)} onChange={setDetail} />

  const topLevel = buildTree(categories).map((n) => n.category)
  const byId = new Map(allCategories.map((c) => [c.id, c]))
  const items = planItems ?? []
  const hasPlan = items.length > 0
  const overall = progress.overall
  const lineFor = (id: string) => progress.categories.find((l) => l.categoryId === id)
  const budgetFor = (id: string) => budgets.find((b) => b.categoryId === id)
  const withLimit = topLevel.filter((c) => lineFor(c.id))
  const noLimit = topLevel.filter((c) => !lineFor(c.id))

  const statusOf = (pct: number, over: boolean) => (over ? STATUS.over : pct >= 80 ? STATUS.warning : STATUS.ok)

  const renderItem = (item: BudgetItem) => {
    const linked = item.categoryIds.filter((id) => !item.categoryIds.includes(allCategories.find((c) => c.id === id)?.parentId ?? ''))
    const spent = linked.length ? linked.reduce((sum, id) => sum + progress.spentByCategory(id), 0) : null
    const pct = spent !== null && item.amount > 0 ? (spent / item.amount) * 100 : 0
    const over = spent !== null && spent > item.amount
    const tone = statusOf(pct, over)
    return (
      <div key={item.id} className="flex items-center gap-1 -mr-1">
        <button
          type="button"
          onClick={() => (spent === null ? setItemSheet({ open: true, item }) : setDetail({ title: item.name, categoryIds: linked, limit: item.amount, item }))}
          className="flex-1 min-w-0 flex flex-col gap-1 text-left"
          aria-label={spent === null ? `Change ${item.name}` : `See what was spent on ${item.name}`}
        >
          <span className="flex items-center justify-between gap-3 text-[16px] font-semibold text-white">
            <span className="truncate">{item.name}</span>
            <span className="tabular-nums shrink-0">{formatCurrency(item.amount)}</span>
          </span>
          {spent !== null ? (
            <>
              <ShareBar pct={pct} color={tone.bar} label={`${item.name}: ${Math.round(pct)} percent used`} />
              <span className="flex items-center justify-between gap-3 text-[13px] tabular-nums">
                <span className="text-secondary">{formatCurrency(spent)} spent</span>
                <span className="font-medium" style={{ color: tone.text }}>{over ? `${formatCurrency(spent - item.amount)} over` : `${formatCurrency(item.amount - spent)} left`}</span>
              </span>
            </>
          ) : (
            <span className="text-[13px] text-secondary">{item.recurring ? 'Fixed amount each month' : `Only ${formatMonthLabel(month)}`}</span>
          )}
        </button>
        <button type="button" onClick={() => setItemSheet({ open: true, item })} aria-label={`Change ${item.name}`} className="w-8 h-11 shrink-0 flex items-center justify-center text-secondary">
          <ChevronRight size={18} />
        </button>
      </div>
    )
  }

  // Pace: how much of the month has gone, against how much of the budget is used.
  const now = new Date()
  const current = isSameMonth(month, now)
  const daysInMonth = getDate(endOfMonth(month))
  const daysLeft = current ? daysInMonth - getDate(now) + 1 : 0
  const perDay = overall && overall.remaining > 0 && daysLeft > 0 ? overall.remaining / daysLeft : 0
  const statusLabel = overall ? (overall.status === 'ok' ? 'On track' : overall.status === 'warning' ? 'Close to limit' : 'Over budget') : ''
  const fact = (label: string, value: string) => (
    <div className="flex flex-col gap-[2px] min-w-0">
      <p className="text-[14px]" style={{ color: PALE }}>{label}</p>
      <p className="text-[20px] font-semibold leading-[1.25] tracking-[-0.015em] text-[#fff] tabular-nums truncate">{value}</p>
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      {overall ? (
        <DarkCard>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[15px]" style={{ color: PALE }}>Budget used</p>
            <p className="text-[14px] font-semibold" style={{ color: overall.status === 'over' ? '#FFB4A6' : overall.status === 'warning' ? '#F5D79F' : PALE }}>{statusLabel}</p>
          </div>
          <p className="text-[clamp(40px,13vw,52px)] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">
            {formatCurrency(overall.spent)}{' '}
            <span className="text-[19px] font-[450] tracking-[-0.01em] ml-1 whitespace-nowrap" style={{ color: PALE }}>of {formatCurrency(overall.limit)}</span>
          </p>
          <HeroBar pct={overall.pct} label={`${overall.pct} percent used`} />
          <div className="grid grid-cols-3 gap-2.5">
            {fact(overall.remaining >= 0 ? 'Left' : 'Over by', formatCurrency(Math.abs(overall.remaining)))}
            {fact(current ? 'Per day' : 'Used', current ? (perDay ? formatCurrency(Math.round(perDay)) : '—') : `${overall.pct}%`)}
            {fact(current ? 'Days left' : 'Planned', current ? String(daysLeft) : formatCurrency(planTotal))}
          </div>
        </DarkCard>
      ) : (
        <Card gap={12}>
          <h2 className={H2}>Plan your month</h2>
          <p className="text-[15px] text-secondary text-pretty">List what you plan to spend each month (EMIs, what you give at home, fuel…). The total becomes your overall budget.</p>
          <Btn size="lg" onClick={() => setItemSheet({ open: true, item: null })}>Add your first plan item</Btn>
        </Card>
      )}
      <p className="text-[13px] text-secondary text-pretty">{`“${VERSES.diligent.text}” ${VERSES.diligent.ref}`}</p>

      <div className="grid grid-cols-1 gap-4 lg:gap-6 lg:grid-cols-2 items-start [&>*]:min-w-0">
        <section className="flex flex-col gap-3.5 bg-card rounded-[28px] p-[18px]">
          <Head
            title={`${formatMonthLabel(month)} plan`}
            sub={hasPlan ? `${items.length} ${items.length === 1 ? 'item' : 'items'}, ${formatCurrency(planTotal)} planned${items.every((i) => i.recurring) ? ' every month' : ''}` : 'Plan everything you will spend this month'}
            action={<Btn onClick={() => setItemSheet({ open: true, item: null })}>Add item</Btn>}
          />
          {items.map(renderItem)}
          {!hasPlan && (
            <p className="text-[14px] text-secondary text-pretty">Add what you plan to spend this month. Mark a line “Every month” (EMIs, what you give at home) and it comes back next month with the same name and amount. Anything else counts for this month only.</p>
          )}
        </section>

        <section className="flex flex-col gap-3.5 bg-card rounded-[28px] p-[18px]">
          <Head
            title="Category limits"
            sub="A limit covers everything under the category"
            action={
              <Btn tone="pale" onClick={() => setAdding(true)}>
                <Plus size={17} /> Category
              </Btn>
            }
          />
          {withLimit.length === 0 && <p className="text-[14px] text-secondary">No limits yet. Set one below.</p>}
          {withLimit.map((c) => {
            const line = lineFor(c.id)!
            const tone = STATUS[line.status]
            return (
              <div key={c.id} className="flex items-center gap-1 -mr-1">
                <button
                  type="button"
                  onClick={() => setDetail({ title: c.name, categoryIds: [c.id], limit: line.limit, category: c, limitFromPlan: !!budgetFor(c.id)?.fromPlan })}
                  className="flex-1 min-w-0 flex flex-col gap-1 text-left"
                  aria-label={`See what was spent on ${c.name}`}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 min-w-0 text-[16px] font-semibold text-white">
                      <CategoryIcon category={c} size={19} />
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="text-[15px] font-semibold tabular-nums shrink-0" style={{ color: line.status === 'ok' ? ink('#1F2D27') : tone.text }}>{line.pct}%</span>
                  </span>
                  <ShareBar pct={line.pct} color={tone.bar} label={`${c.name} ${line.pct} percent used`} />
                  <span className="flex items-center justify-between gap-3 text-[13px] tabular-nums">
                    <span className="text-secondary">{formatCurrency(line.spent)} of {formatCurrency(line.limit)}</span>
                    <span className="font-medium" style={{ color: tone.text }}>{line.remaining >= 0 ? `${formatCurrency(line.remaining)} left` : `${formatCurrency(-line.remaining)} over`}</span>
                  </span>
                </button>
                <button type="button" onClick={() => setLimitFor(c)} aria-label={`Change the limit for ${c.name}`} className="w-8 h-11 shrink-0 flex items-center justify-center text-secondary">
                  <ChevronRight size={18} />
                </button>
              </div>
            )
          })}
        </section>
      </div>

      {noLimit.length > 0 && (
        <section className="flex flex-col gap-1 bg-card rounded-[28px] p-[18px]">
          <h2 className={`${H2} mb-1`}>No limit yet</h2>
          <div className="lg:grid lg:grid-cols-2 lg:gap-x-12">
          {noLimit.map((c) => (
            <div key={c.id} className="flex items-center gap-3 min-h-[66px]">
              <button type="button" onClick={() => setDetail({ title: c.name, categoryIds: [c.id], category: c })} className="flex items-center gap-3 flex-1 min-w-0 text-left" aria-label={`See what was spent on ${c.name}`}>
                <KindDisc category={c} byId={byId} />
                <span className="flex flex-col gap-[1px] min-w-0">
                  <span className="text-[15px] font-semibold text-white truncate">{c.name}</span>
                  <span className="text-[13px] text-secondary tabular-nums">{formatCurrency(progress.spentByCategory(c.id))} spent</span>
                </span>
              </button>
              <Btn tone="pale" onClick={() => setLimitFor(c)}>Set limit</Btn>
            </div>
          ))}
          </div>
        </section>
      )}

      <LimitSheet
        category={limitFor}
        current={limitFor ? budgetFor(limitFor.id)?.monthlyLimit : undefined}
        fromPlan={!!(limitFor && budgetFor(limitFor.id)?.fromPlan)}
        spent={limitFor ? progress.spentByCategory(limitFor.id) : 0}
        onClose={() => setLimitFor(null)}
        onSeeSpending={() => {
          if (limitFor) setDetail({ title: limitFor.name, categoryIds: [limitFor.id], limit: budgetFor(limitFor.id)?.monthlyLimit, category: limitFor, limitFromPlan: !!budgetFor(limitFor.id)?.fromPlan })
          setLimitFor(null)
        }}
      />
      <BudgetItemSheet open={itemSheet.open} month={month} item={itemSheet.item} onClose={() => setItemSheet({ open: false, item: null })} />
      <NewCategorySheet open={adding} onClose={() => setAdding(false)} onCreated={() => setAdding(false)} />
    </div>
  )
}
