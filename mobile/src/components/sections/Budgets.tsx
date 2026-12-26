import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { endOfMonth, format, getDate, isSameMonth } from 'date-fns'
import { router } from 'expo-router'
import { ChevronRight, Plus } from 'lucide-react-native'
import { budgetItemRepo, budgetRepo } from '@shared/db/repository'
import { useBudgetItems, useEffectiveBudgets } from '@shared/hooks/useLiveData'
import { budgetProgress } from '@shared/lib/budgets'
import { buildTree, parentMap } from '@shared/lib/categoryTree'
import { formatCurrency } from '@shared/lib/currency'
import { itemsForMonth, monthKey } from '@shared/lib/planMonth'
import { reimbursableIds } from '@shared/lib/reimbursement'
import { VERSES } from '@shared/lib/scripture'
import type { BudgetItem, Category, Expense } from '@shared/types'
import { Button, Card, Txt, useIsWide } from '@/components/ui'
import { Choice, ChoiceRow, Empty, Input, ListRow, Sheet, confirm, errorText, fromAmount, toAmount } from '@/components/kit'
import { TransactionRow } from '@/components/rows'
import { ACard, BigAmount, Btn, DarkCard, H2, Head, HeroBar, KindDisc, PALE, STATUS, ShareBar } from '@/components/analytics'
import { CatIcon, V2 } from '@/components/addkit'
import { useMonth } from '@/lib/month'
import { useTheme } from '@/theme'

/**
 * Budgets, as on the web: how the month is going overall, the month's plan, and a limit for any category.
 * A change to a repeating plan line applies from the month you are looking at onwards; earlier months keep theirs.
 */
export function BudgetsSection({ month }: { month: Date }) {
  const wide = useIsWide()
  const m = useMonth(month)
  const budgets = useEffectiveBudgets(month)
  const allItems = useBudgetItems()
  const items = useMemo(() => itemsForMonth(allItems, month) ?? [], [allItems, month])
  const [itemSheet, setItemSheet] = useState<{ item?: BudgetItem } | null>(null)
  const [limitFor, setLimitFor] = useState<Category | null>(null)
  const [detail, setDetail] = useState<{ title: string; ids: string[] } | null>(null)

  const categories = useMemo(() => m.categories.filter((c) => !c.archived), [m.categories])
  const parents = useMemo(() => parentMap(categories), [categories])
  const planTotal = items.reduce((s, i) => s + i.amount, 0)
  const progress = useMemo(
    () => (budgets ? budgetProgress(budgets, m.expenses, month, { parents, reimbursable: reimbursableIds(categories), overallLimit: planTotal }) : null),
    [budgets, m.expenses, month, parents, categories, planTotal],
  )
  const tops = useMemo(() => buildTree(categories).map((n) => n.category), [categories])

  if (!progress || !budgets) return <Card><Empty>Loading…</Empty></Card>

  const overall = progress.overall
  const now = new Date()
  const current = isSameMonth(month, now)
  const daysInMonth = getDate(endOfMonth(month))
  const daysLeft = current ? daysInMonth - getDate(now) + 1 : 0
  const perDay = overall && overall.remaining > 0 && daysLeft > 0 ? overall.remaining / daysLeft : 0
  const monthPct = current ? (getDate(now) / daysInMonth) * 100 : null
  const lineFor = (id: string) => progress.categories.find((l) => l.categoryId === id)
  const typedLimit = (id: string) => budgets.find((b) => b.categoryId === id && !('fromPlan' in b && b.fromPlan))
  const withLimit = tops.filter((c) => lineFor(c.id))
  const noLimit = tops.filter((c) => !lineFor(c.id))
  const monthLabel = format(month, 'MMMM yyyy')

  const tone = (pct: number, over: boolean) => (over ? STATUS.over : pct >= 80 ? STATUS.warning : STATUS.ok)
  const chev = <View style={{ width: 28, height: 44, alignItems: 'center', justifyContent: 'center' }}><ChevronRight size={18} color={V2.muted} /></View>
  const fact = (label: string, value: string) => (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Txt size={14} color={PALE}>{label}</Txt>
      <Txt weight="semibold" size={20} color={V2.white} numberOfLines={1} style={{ letterSpacing: -0.3, fontVariant: ['tabular-nums'] }}>{value}</Txt>
    </View>
  )
  const statusLabel = overall ? (overall.status === 'ok' ? 'On track' : overall.status === 'warning' ? 'Close to limit' : 'Over budget') : ''
  void monthPct

  return (
    <View style={{ gap: 16 }}>
      {overall ? (
        <DarkCard>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Txt size={15} color={PALE}>Budget used</Txt>
            <Txt weight="semibold" size={14} color={overall.status === 'over' ? '#FFB4A6' : overall.status === 'warning' ? '#F5D79F' : PALE}>{statusLabel}</Txt>
          </View>
          <BigAmount value={formatCurrency(overall.spent)} of={`of ${formatCurrency(overall.limit)}`} size={wide ? 52 : 46} />
          <HeroBar value={overall.pct} label={`${overall.pct} percent used`} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {fact(overall.remaining >= 0 ? 'Left' : 'Over by', formatCurrency(Math.abs(overall.remaining)))}
            {fact(current ? 'Per day' : 'Used', current ? (perDay ? formatCurrency(Math.round(perDay)) : '—') : `${overall.pct}%`)}
            {fact(current ? 'Days left' : 'Planned', current ? String(daysLeft) : formatCurrency(planTotal))}
          </View>
        </DarkCard>
      ) : (
        <ACard gap={12}>
          <H2>Plan your month</H2>
          <Txt size={15} color={V2.muted} style={{ lineHeight: 21 }}>List what you plan to spend each month (EMIs, what you give at home, fuel…). The total becomes your overall budget.</Txt>
          <Btn size="lg" title="Add your first plan item" onPress={() => setItemSheet({})} />
        </ACard>
      )}
      <Txt size={13} color={V2.muted} style={{ lineHeight: 18 }}>{`“${VERSES.diligent.text}” ${VERSES.diligent.ref}`}</Txt>

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: 'flex-start' }}>
        <ACard gap={14} style={{ borderRadius: 28, flex: wide ? 1 : undefined, alignSelf: 'stretch' }}>
          <Head
            title={`${monthLabel} plan`}
            sub={items.length ? `${items.length} ${items.length === 1 ? 'item' : 'items'}, ${formatCurrency(planTotal)} planned${items.every((i) => i.recurring) ? ' every month' : ''}` : 'Plan everything you will spend this month'}
            action={<Btn title="Add item" onPress={() => setItemSheet({})} />}
          />
          {items.map((item) => {
            const linked = item.categoryIds.filter((id) => !item.categoryIds.includes(parents.get(id) ?? ''))
            const spent = linked.length ? linked.reduce((s, id) => s + progress.spentByCategory(id), 0) : null
            const pct = spent !== null && item.amount > 0 ? (spent / item.amount) * 100 : 0
            const over = spent !== null && spent > item.amount
            const c = tone(pct, over)
            return (
              <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: -6 }}>
                <Pressable onPress={() => (spent === null ? setItemSheet({ item }) : setDetail({ title: item.name, ids: linked }))} accessibilityRole="button" accessibilityLabel={item.name} style={({ pressed }) => ({ flex: 1, minWidth: 0, gap: 4, opacity: pressed ? 0.75 : 1 })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <Txt weight="semibold" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{item.name}</Txt>
                    <Txt weight="semibold" size={16} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(item.amount)}</Txt>
                  </View>
                  {spent !== null ? (
                    <>
                      <ShareBar value={pct} color={c.bar} label={`${item.name}: ${Math.round(pct)} percent used`} />
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                        <Txt size={13} color={V2.muted}>{formatCurrency(spent)} spent</Txt>
                        <Txt weight="medium" size={13} color={c.text}>{over ? `${formatCurrency(spent - item.amount)} over` : `${formatCurrency(item.amount - spent)} left`}</Txt>
                      </View>
                    </>
                  ) : (
                    <Txt size={13} color={V2.muted}>{item.recurring ? 'Fixed amount each month' : `Only ${monthLabel}`}</Txt>
                  )}
                </Pressable>
                <Pressable onPress={() => setItemSheet({ item })} accessibilityRole="button" accessibilityLabel={`Change ${item.name}`} hitSlop={6}>{chev}</Pressable>
              </View>
            )
          })}
          {items.length === 0 && <Txt size={14} color={V2.muted} style={{ lineHeight: 20 }}>Add what you plan to spend this month. Mark a line “Every month” (EMIs, what you give at home) and it comes back next month with the same name and amount. Anything else counts for this month only.</Txt>}
        </ACard>

        <ACard gap={14} style={{ borderRadius: 28, flex: wide ? 1 : undefined, alignSelf: 'stretch' }}>
          <Head title="Category limits" sub="A limit covers everything under the category" action={<Btn tone="pale" title="Category" icon={<Plus size={17} color={V2.ink} />} onPress={() => router.push('/categories')} />} />
          {withLimit.length === 0 && <Txt size={14} color={V2.muted}>No limits yet. Set one below.</Txt>}
          {withLimit.map((c) => {
            const line = lineFor(c.id)!
            const col = STATUS[line.status]
            return (
              <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: -6 }}>
                <Pressable onPress={() => setDetail({ title: c.name, ids: [c.id] })} accessibilityRole="button" accessibilityLabel={`See what was spent on ${c.name}`} style={({ pressed }) => ({ flex: 1, minWidth: 0, gap: 4, opacity: pressed ? 0.75 : 1 })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                      <CatIcon category={c} size={19} color={V2.ink} />
                      <Txt weight="semibold" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{c.name}</Txt>
                    </View>
                    <Txt weight="semibold" size={15} color={line.status === 'ok' ? V2.ink : col.text}>{line.pct}%</Txt>
                  </View>
                  <ShareBar value={line.pct} color={col.bar} label={`${c.name} ${line.pct} percent used`} />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                    <Txt size={13} color={V2.muted}>{formatCurrency(line.spent)} of {formatCurrency(line.limit)}</Txt>
                    <Txt weight="medium" size={13} color={col.text}>{line.remaining >= 0 ? `${formatCurrency(line.remaining)} left` : `${formatCurrency(-line.remaining)} over`}</Txt>
                  </View>
                </Pressable>
                <Pressable onPress={() => setLimitFor(c)} accessibilityRole="button" accessibilityLabel={`Change the limit for ${c.name}`} hitSlop={6}>{chev}</Pressable>
              </View>
            )
          })}
        </ACard>
      </View>

      {noLimit.length > 0 && (
        <ACard gap={4} style={{ borderRadius: 28 }}>
          <View style={{ marginBottom: 4 }}><H2>No limit yet</H2></View>
          {noLimit.map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66 }}>
              <Pressable onPress={() => setDetail({ title: c.name, ids: [c.id] })} accessibilityRole="button" accessibilityLabel={`See what was spent on ${c.name}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <KindDisc category={c} byId={m.byId} />
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Txt weight="semibold" size={15} numberOfLines={1}>{c.name}</Txt>
                  <Txt size={13} color={V2.muted}>{formatCurrency(progress.spentByCategory(c.id))} spent</Txt>
                </View>
              </Pressable>
              <Btn tone="pale" title="Set limit" onPress={() => setLimitFor(c)} />
            </View>
          ))}
        </ACard>
      )}

      {itemSheet && <PlanItemForm key={itemSheet.item?.id ?? 'new'} item={itemSheet.item} month={monthKey(month)} categories={categories} onClose={() => setItemSheet(null)} />}
      {limitFor && <LimitForm key={limitFor.id} category={limitFor} current={typedLimit(limitFor.id)?.monthlyLimit} planned={lineFor(limitFor.id)?.limit} onClose={() => setLimitFor(null)} />}
      {detail && <SpendDetail title={detail.title} ids={detail.ids} expenses={m.monthExpenses} parents={parents} byId={m.byId} onClose={() => setDetail(null)} />}
    </View>
  )
}

function PlanItemForm({ item, month, categories, onClose }: { item?: BudgetItem; month: string; categories: Category[]; onClose: () => void }) {
  const t = useTheme()
  const [name, setName] = useState(item?.name ?? '')
  const [amount, setAmount] = useState(fromAmount(item?.amount))
  const [recurring, setRecurring] = useState(item?.recurring ?? true)
  const [ids, setIds] = useState<string[]>(item?.categoryIds ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const tops = categories.filter((c) => !c.parentId)

  const toggle = (id: string) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  async function save() {
    const value = toAmount(amount)
    if (!name.trim()) return setError('Give the line a name, like “Home loan EMI”.')
    if (!(value > 0)) return setError('Enter the amount.')
    setBusy(true)
    const values = { name: name.trim(), amount: value, categoryIds: ids, recurring }
    try {
      if (item) await budgetItemRepo.saveForMonth(item, values, month)
      else await budgetItemRepo.add({ ...values, month })
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  async function remove() {
    if (!item) return
    const message = item.recurring ? 'It stops from this month on. Earlier months keep it.' : 'It is removed from this month.'
    if (!(await confirm(`Remove ${item.name}?`, message, 'Remove'))) return
    setBusy(true)
    try {
      await budgetItemRepo.removeForMonth(item, month)
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={item ? 'Change plan line' : 'Add to the plan'}>
      <Input label="Name" value={name} onChangeText={setName} placeholder="e.g. Home loan EMI" autoFocus={!item} />
      <Input label="Amount" value={amount} onChangeText={setAmount} money placeholder="0" />
      <View>
        <Txt size={13} color={t.secondary} style={{ marginBottom: 10 }}>How often</Txt>
        <ChoiceRow>
          <Choice label="Every month" active={recurring} onPress={() => setRecurring(true)} />
          <Choice label="This month only" active={!recurring} onPress={() => setRecurring(false)} />
        </ChoiceRow>
        {item?.recurring && <Txt size={12} color={t.tertiary} style={{ marginTop: 8 }}>A change applies from this month on. Earlier months keep the old amount.</Txt>}
      </View>
      <View>
        <Txt size={13} color={t.secondary} style={{ marginBottom: 4 }}>Track spending from (optional)</Txt>
        <Txt size={12} color={t.tertiary} style={{ marginBottom: 10 }}>Spending in these categories is shown against this line.</Txt>
        <ChoiceRow>
          {tops.map((c) => (
            <Choice key={c.id} label={c.name} active={ids.includes(c.id)} onPress={() => toggle(c.id)} />
          ))}
        </ChoiceRow>
      </View>
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <Button variant="gradient" title={item ? 'Save changes' : 'Add line'} onPress={save} loading={busy} />
      {item && <Button variant="danger" title="Remove from the plan" onPress={remove} />}
    </Sheet>
  )
}

function LimitForm({ category, current, planned, onClose }: { category: Category; current?: number; planned?: number; onClose: () => void }) {
  const t = useTheme()
  const [amount, setAmount] = useState(fromAmount(current))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(value: number) {
    setBusy(true)
    try {
      await budgetRepo.set(category.id, value)
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={`${category.name} limit`}>
      <Input label="Monthly limit" value={amount} onChangeText={setAmount} money placeholder="0" autoFocus hint={!current && planned ? `Your plan gives it ${formatCurrency(planned)} now. A limit typed here takes its place.` : 'Everything under this category counts.'} />
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <Button variant="gradient" title="Save limit" onPress={() => save(toAmount(amount) || 0)} loading={busy} disabled={!(toAmount(amount) > 0)} />
      {current ? <Button variant="danger" title="Remove the limit" onPress={() => save(0)} /> : null}
    </Sheet>
  )
}

function SpendDetail({ title, ids, expenses, parents, byId, onClose }: { title: string; ids: string[]; expenses: Expense[]; parents: Map<string, string>; byId: Map<string, Category>; onClose: () => void }) {
  const list = expenses.filter((e) => ids.includes(e.categoryId) || ids.includes(parents.get(e.categoryId) ?? '')).sort((a, b) => b.date.localeCompare(a.date))
  const total = list.reduce((s, e) => s + e.amount, 0)
  return (
    <Sheet open onClose={onClose} title={`${title} · ${formatCurrency(total)}`}>
      {list.length === 0 ? <Empty>Nothing spent here this month.</Empty> : list.map((e) => <TransactionRow key={e.id} txn={{ kind: 'expense', row: e }} byId={byId} />)}
      <ListRow
        title="See all transactions"
        onPress={() => {
          onClose()
          router.navigate({ pathname: '/insights', params: { section: 'transactions' } })
        }}
      />
    </Sheet>
  )
}
