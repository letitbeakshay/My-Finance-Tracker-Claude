import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { endOfMonth, format, getDate, isSameMonth } from 'date-fns'
import { router } from 'expo-router'
import { ChevronRight, Pencil, Plus, Repeat } from 'lucide-react-native'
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
import { Choice, ChoiceRow, Empty, Input, ListRow, Meter, Sheet, confirm, errorText, fromAmount, statusColor, toAmount } from '@/components/kit'
import { CategoryBadgeIcon } from '@/components/home'
import { TransactionRow } from '@/components/rows'
import { CardHead, Hero, HeroStats, SmallButton } from '@/components/section'
import { useMonth } from '@/lib/month'
import { useTheme } from '@/theme'

/**
 * Budgets, as on the web: how the month is going overall, the month's plan, and a limit for any category.
 * A change to a repeating plan line applies from the month you are looking at onwards; earlier months keep theirs.
 */
export function BudgetsSection({ month }: { month: Date }) {
  const t = useTheme()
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

  const planCard = (
    <Card padded={false}>
      <CardHead
        style={{ padding: 20, paddingBottom: 12 }}
        title={`${monthLabel} plan`}
        note={items.length ? `${items.length} ${items.length === 1 ? 'item' : 'items'} · ${formatCurrency(planTotal)} planned` : 'Plan everything you will spend this month'}
        action={<SmallButton primary label="Add item" onPress={() => setItemSheet({})} icon={<Plus size={16} strokeWidth={2.6} color={t.onPrimary} />} />}
      />
      {[
        { key: 'repeat', title: 'Every month', note: 'Comes back each month', list: items.filter((i) => i.recurring) },
        { key: 'once', title: `Only ${monthLabel}`, note: 'Does not carry over', list: items.filter((i) => !i.recurring) },
      ].map((g) =>
        g.list.length === 0 ? null : (
          <View key={g.key}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingVertical: 8, backgroundColor: t.surface + '99', borderTopWidth: 1, borderBottomWidth: 1, borderColor: t.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                {g.key === 'repeat' && <Repeat size={13} color={t.secondary} />}
                <Txt weight="semibold" size={12} color={t.secondary} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {g.title} <Txt size={12} color={t.tertiary}>· {g.note}</Txt>
                </Txt>
              </View>
              <Txt weight="semibold" size={12} color={t.secondary}>{formatCurrency(g.list.reduce((s, i) => s + i.amount, 0))}</Txt>
            </View>
            {g.list.map((item, idx) => {
              const linked = item.categoryIds.filter((id) => !item.categoryIds.includes(parents.get(id) ?? ''))
              const spent = linked.length ? linked.reduce((s, id) => s + progress.spentByCategory(id), 0) : null
              const pct = spent !== null && item.amount > 0 ? (spent / item.amount) * 100 : 0
              const status = spent === null ? 'ok' : spent > item.amount ? 'over' : pct >= 80 ? 'warning' : 'ok'
              const color = statusColor(t, status)
              return (
                <View key={item.id} style={{ flexDirection: 'row', alignItems: 'stretch', borderTopWidth: idx ? 1 : 0, borderColor: t.border }}>
                  <Pressable disabled={spent === null} onPress={() => setDetail({ title: item.name, ids: linked })} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, paddingLeft: 20, paddingVertical: 16, opacity: pressed ? 0.7 : 1 })}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, minWidth: 0 }}>
                        <Txt weight="medium" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{item.name}</Txt>
                        {spent !== null && <ChevronRight size={15} color={t.tertiary} />}
                      </View>
                      <Txt weight="semibold" size={16} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(item.amount)}</Txt>
                    </View>
                    {spent !== null ? (
                      <View style={{ marginTop: 10 }}>
                        <Meter pct={pct} color={color} />
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                          <Txt size={12} color={t.tertiary}>{formatCurrency(spent)} spent</Txt>
                          <Txt size={12} color={status === 'ok' ? t.tertiary : color}>{spent > item.amount ? `${formatCurrency(spent - item.amount)} over` : `${formatCurrency(item.amount - spent)} left`}</Txt>
                        </View>
                      </View>
                    ) : (
                      <Txt size={12} color={t.tertiary} style={{ marginTop: 4 }}>Fixed amount, not linked to a category</Txt>
                    )}
                  </Pressable>
                  <Pressable onPress={() => setItemSheet({ item })} accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`} style={{ width: 56, alignItems: 'center', justifyContent: 'center' }}>
                    <Pencil size={16} color={t.tertiary} />
                  </Pressable>
                </View>
              )
            })}
          </View>
        ),
      )}
      {items.length === 0 && (
        <Txt size={13} color={t.tertiary} style={{ paddingHorizontal: 20, paddingBottom: 24, lineHeight: 19 }}>
          Add what you plan to spend this month. Mark a line “Every month” (EMIs, what you give at home) and it comes back next month with the same name and amount. Anything else counts for this month only.
        </Txt>
      )}
    </Card>
  )

  const limitsCard = (
    <Card padded={false}>
      <CardHead
        style={{ padding: 20, paddingBottom: 12 }}
        title="Category limits"
        note="A limit covers everything under the category"
        action={<SmallButton label="Category" onPress={() => router.push('/categories')} icon={<Plus size={16} strokeWidth={2.6} color={t.text} />} />}
      />
      {withLimit.map((c, i) => {
        const line = lineFor(c.id)!
        const color = statusColor(t, line.status)
        return (
          <View key={c.id} style={{ flexDirection: 'row', alignItems: 'stretch', borderTopWidth: i ? 1 : 0, borderColor: t.border }}>
            <Pressable onPress={() => setDetail({ title: c.name, ids: [c.id] })} accessibilityRole="button" accessibilityLabel={`See what was spent on ${c.name}`} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 20, paddingVertical: 16, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
                <CategoryBadgeIcon category={c} color={t.secondary} size={18} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, minWidth: 0 }}>
                    <Txt weight="medium" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{c.name}</Txt>
                    <ChevronRight size={15} color={t.tertiary} />
                  </View>
                  <Txt weight="semibold" size={13} color={line.status === 'ok' ? t.secondary : color}>{line.pct}%</Txt>
                </View>
                <View style={{ marginTop: 8 }}><Meter pct={line.pct} color={color} /></View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                  <Txt size={12} color={t.tertiary}>{formatCurrency(line.spent)} of {formatCurrency(line.limit)}</Txt>
                  <Txt size={12} color={line.status === 'ok' ? t.tertiary : color}>{line.remaining >= 0 ? `${formatCurrency(line.remaining)} left` : `${formatCurrency(-line.remaining)} over`}</Txt>
                </View>
              </View>
            </Pressable>
            <Pressable onPress={() => setLimitFor(c)} accessibilityRole="button" accessibilityLabel={`Change the limit for ${c.name}`} style={{ width: 56, alignItems: 'center', justifyContent: 'center' }}>
              <Pencil size={16} color={t.tertiary} />
            </Pressable>
          </View>
        )
      })}
      {noLimit.length > 0 && (
        <>
          <Txt weight="semibold" size={12} color={t.tertiary} style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 }}>No limit yet</Txt>
          <View style={{ paddingBottom: 8 }}>
            {noLimit.map((c, i) => (
              <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: t.border }}>
                <Pressable onPress={() => setDetail({ title: c.name, ids: [c.id] })} accessibilityRole="button" accessibilityLabel={`See what was spent on ${c.name}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
                    <CategoryBadgeIcon category={c} color={t.secondary} size={16} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt size={15} numberOfLines={1}>{c.name}</Txt>
                    <Txt size={12} color={t.tertiary}>{formatCurrency(progress.spentByCategory(c.id))} spent</Txt>
                  </View>
                </Pressable>
                <Pressable onPress={() => setLimitFor(c)} accessibilityRole="button" style={({ pressed }) => ({ height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
                  <Txt weight="semibold" size={13} color={t.accentInk}>Set limit</Txt>
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}
    </Card>
  )

  return (
    <View style={{ gap: 20 }}>
      {overall ? (
        <Hero label="Overall budget" value={overall.spent} of={`of ${formatCurrency(overall.limit)}`} pill={overall.status === 'ok' ? 'On track' : overall.status === 'warning' ? 'Close to limit' : 'Over budget'}>
          <View style={{ marginTop: 20 }}>
            <Meter pct={overall.pct} color={overall.status === 'over' ? '#ffd9d2' : '#ffffff'} track="rgba(255,255,255,0.3)" height={12} />
            {monthPct !== null && <View style={{ position: 'absolute', left: `${monthPct}%`, top: -4, bottom: -4, width: 2, borderRadius: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} />}
          </View>
          {monthPct !== null && <Txt size={11} color="rgba(255,255,255,0.8)" style={{ marginTop: 6 }}>The dark line marks how far through the month you are.</Txt>}
          <HeroStats
            items={[
              { label: overall.remaining >= 0 ? 'Left' : 'Over by', value: formatCurrency(Math.abs(overall.remaining)) },
              { label: current ? 'Per day' : 'Used', value: current ? (perDay ? formatCurrency(Math.round(perDay)) : '—') : `${overall.pct}%` },
              { label: current ? 'Days left' : 'Monthly plan', value: current ? String(daysLeft) : formatCurrency(planTotal) },
            ]}
          />
          <Txt size={12} color="rgba(255,255,255,0.8)" style={{ marginTop: 20, fontStyle: 'italic', lineHeight: 19 }}>“{VERSES.diligent.text}” — {VERSES.diligent.ref}</Txt>
        </Hero>
      ) : (
        <Card>
          <Txt weight="bold" size={18}>Plan your month</Txt>
          <Txt size={14} color={t.secondary} style={{ marginTop: 4, lineHeight: 21 }}>List what you plan to spend each month (EMIs, what you give at home, fuel…). The total becomes your overall budget.</Txt>
          <Button title="Add your first plan item" onPress={() => setItemSheet({})} style={{ marginTop: 16, alignSelf: 'flex-start', paddingHorizontal: 24, height: 48 }} />
          <Txt size={12} color={t.tertiary} style={{ marginTop: 20, fontStyle: 'italic', lineHeight: 18 }}>“{VERSES.diligent.text}” — {VERSES.diligent.ref}</Txt>
        </Card>
      )}

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20, alignItems: 'flex-start' }}>
        <View style={{ flex: wide ? 1 : undefined, alignSelf: 'stretch' }}>{planCard}</View>
        <View style={{ flex: wide ? 1 : undefined, alignSelf: 'stretch' }}>{limitsCard}</View>
      </View>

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
          router.navigate({ pathname: '/dashboard', params: { section: 'transactions' } })
        }}
      />
    </Sheet>
  )
}
