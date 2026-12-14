import { useMemo, useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { addMonths, format, isSameMonth, subMonths } from 'date-fns'
import { Banknote, Check, ChevronLeft, ChevronRight, CreditCard, Landmark, ListFilter, Search, Settings, Smartphone, Wallet, X } from 'lucide-react-native'
import { paymentMethodBreakdown, regretExpenses, typeBreakdown } from '@shared/lib/analytics'
import { formatCurrency } from '@shared/lib/currency'
import { PAYMENT_METHODS } from '@shared/lib/paymentIcons'
import { EXPENSE_TYPE_LABELS, PAYMENT_METHOD_LABELS, type ExpenseType, type PaymentMethod } from '@shared/types'
import { Button, Card, IconChip, Screen, Txt, NO_OUTLINE, useIsWide } from '@/components/ui'
import { Choice, ChoiceRow, Meter, Sheet } from '@/components/kit'
import { CategoryBadgeIcon } from '@/components/home'
import { SpendExplorer } from '@/components/SpendExplorer'
import { TransactionRow } from '@/components/rows'
import { useMonth } from '@/lib/month'
import { useTheme } from '@/theme'

const PAY_ICON: Record<PaymentMethod, typeof Check> = { upi: Smartphone, credit_card: CreditCard, debit_card: CreditCard, cash: Banknote, bank_transfer: Landmark, wallet: Wallet }

type Filters = { categoryId: string | null; type: ExpenseType | null; paymentMethod: PaymentMethod | null }
const NO_FILTERS: Filters = { categoryId: null, type: null, paymentMethod: null }
const FILTER_TYPES: ExpenseType[] = ['giving', 'need', 'want', 'savings']

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  const t = useTheme()
  return (
    <View>
      <Txt weight="medium" size={13} color={t.secondary} style={{ marginBottom: 10 }}>{label}</Txt>
      <ChoiceRow>{children}</ChoiceRow>
    </View>
  )
}

/** Insights: the same page as the web app's: totals by type, search, and where the month's money went. */
export default function InsightsScreen() {
  const t = useTheme()
  const wide = useIsWide()
  const [month, setMonth] = useState(() => new Date())
  const m = useMonth(month)
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [filterOpen, setFilterOpen] = useState(false)
  const activeFilters = Object.values(filters).filter(Boolean).length

  const list = m.monthExpenses
  const breakdown = useMemo(() => typeBreakdown(list), [list])
  const pay = useMemo(() => paymentMethodBreakdown(list), [list])
  const regrets = useMemo(() => regretExpenses(list), [list])
  const total = list.reduce((s, e) => s + e.amount, 0)

  const query = q.trim().toLowerCase()
  // Searching or filtering shows the matching expenses instead of the charts, as on the web.
  const searching = !!query || activeFilters > 0
  const results = useMemo(() => {
    let out = list
    if (filters.categoryId) out = out.filter((e) => e.categoryId === filters.categoryId)
    if (filters.type) out = out.filter((e) => e.type === filters.type)
    if (filters.paymentMethod) out = out.filter((e) => e.paymentMethod === filters.paymentMethod)
    if (query)
      out = out.filter((e) => {
        const c = m.byId.get(e.categoryId)
        return c?.name.toLowerCase().includes(query) || e.notes?.toLowerCase().includes(query) || String(e.amount).includes(query)
      })
    return out
  }, [list, query, filters, m.byId])
  const atNow = isSameMonth(month, new Date())

  return (
    <Screen maxWidth={wide ? 980 : undefined}>
      {/* Month */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 24, marginTop: 2 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => setMonth((d) => subMonths(d, 1))} accessibilityRole="button" accessibilityLabel="Previous month" hitSlop={8} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <ChevronLeft size={20} color={t.tertiary} strokeWidth={2.2} />
          </Pressable>
          <Txt weight="bold" size={19}>{format(month, 'MMMM yyyy')}</Txt>
          <Pressable onPress={() => !atNow && setMonth((d) => addMonths(d, 1))} disabled={atNow} accessibilityRole="button" accessibilityLabel="Next month" hitSlop={8} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: atNow ? 0.3 : 1 }}>
            <ChevronRight size={20} color={t.tertiary} strokeWidth={2.2} />
          </Pressable>
        </View>
        <IconChip label="Settings" size={40} onPress={() => router.push('/settings')} style={{ marginLeft: 8, backgroundColor: t.surface }}>
          <Settings size={17} color={t.text} strokeWidth={1.8} />
        </IconChip>
      </View>

      {list.length === 0 ? (
        <Txt size={15} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 40 }}>{m.loading ? 'Loading…' : 'No expenses this month yet.'}</Txt>
      ) : (
        <>
          {/* Totals: two to a row on phones, one row on wide screens */}
          {(() => {
            const items = [
              { label: 'Total spent', amount: total, color: t.text },
              { label: 'Needs', amount: breakdown.needs, color: t.need },
              { label: 'Wants', amount: breakdown.wants, color: t.want },
              { label: 'Savings', amount: breakdown.savings, color: t.savings },
              { label: 'Giving', amount: breakdown.giving, color: t.giving },
            ]
            const rows = wide ? [items] : [items.slice(0, 2), items.slice(2, 4), items.slice(4)]
            return (
              <View style={{ gap: 12, marginBottom: 28 }}>
                {rows.map((row, r) => (
                  <View key={r} style={{ flexDirection: 'row', gap: 12 }}>
                    {row.map((x) => (
                      <Card key={x.label} style={{ flex: 1 }}>
                        <Txt size={13} color={t.secondary}>{x.label}</Txt>
                        <Txt weight="bold" size={21} color={x.color} style={{ marginTop: 6, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>{formatCurrency(x.amount)}</Txt>
                      </Card>
                    ))}
                    {!wide && row.length === 1 && <View style={{ flex: 1 }} />}
                  </View>
                ))}
              </View>
            )
          })()}

          {/* Search */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 24 }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
            <Search size={17} color={t.tertiary} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search category, amount, notes…"
              placeholderTextColor={t.tertiary}
              style={[{ flex: 1, fontSize: 15, color: t.text, fontFamily: 'InstrumentSans_400Regular' }, NO_OUTLINE]}
              accessibilityLabel="Search this month's expenses"
            />
            {q.length > 0 && (
              <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
                <X size={17} color={t.tertiary} />
              </Pressable>
            )}
          </View>
          <Pressable onPress={() => setFilterOpen(true)} accessibilityRole="button" accessibilityLabel="Filters" style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
            <ListFilter size={18} color={t.secondary} />
            {activeFilters > 0 && (
              <View style={{ position: 'absolute', top: -2, right: -2, width: 16, height: 16, borderRadius: 8, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Txt weight="bold" size={10} color={t.onPrimary}>{activeFilters}</Txt>
              </View>
            )}
          </Pressable>
          </View>

          {searching ? (
            <View>
              <Txt weight="semibold" size={17} style={{ marginBottom: 4 }}>{results.length} result{results.length === 1 ? '' : 's'}</Txt>
              {results.length === 0 ? (
                <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 24 }}>No matching transactions.</Txt>
              ) : (
                results.map((e, i) => (
                  <View key={e.id} style={{ borderTopWidth: i ? 1 : 0, borderColor: t.border }}>
                    <TransactionRow txn={{ kind: 'expense', row: e }} byId={m.byId} onPress={() => router.push({ pathname: '/add', params: { id: e.id } })} />
                  </View>
                ))
              )}
            </View>
          ) : (
            <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20, alignItems: 'flex-start' }}>
              <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : '100%', gap: 20 }}>
                <SpendExplorer expenses={m.ownExpenses} month={month} categories={m.categories} onSelect={(e) => router.push({ pathname: '/add', params: { id: e.id } })} />
                <PaymentMethods pay={pay} />
              </View>
              <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : '100%', gap: 20 }}>
                {regrets.length > 0 && (
                  <View>
                    <Txt weight="semibold" size={17}>Things you may regret</Txt>
                    <Txt size={13} color={t.secondary} style={{ marginBottom: 12, marginTop: 2 }}>Large “want” purchases this month</Txt>
                    <View style={{ gap: 10 }}>
                      {regrets.map((e) => {
                        const c = m.byId.get(e.categoryId)
                        return (
                          <Pressable key={e.id} onPress={() => router.push({ pathname: '/add', params: { id: e.id } })} accessibilityRole="button">
                            <Card padded={false}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
                                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.wantSoft, alignItems: 'center', justifyContent: 'center' }}>
                                  <CategoryBadgeIcon category={c} color={t.want} size={18} />
                                </View>
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <Txt weight="medium" size={15} numberOfLines={1}>{e.notes || c?.name || 'Purchase'}</Txt>
                                  <Txt weight="semibold" size={12} color={t.want}>Want</Txt>
                                </View>
                                <Txt weight="bold" size={15} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(e.amount)}</Txt>
                              </View>
                            </Card>
                          </Pressable>
                        )
                      })}
                    </View>
                  </View>
                )}

                <Necessary list={list} />

                {/* Monthly summary */}
                <Card>
                  <Txt weight="semibold" size={17} style={{ marginBottom: 16 }}>Monthly summary</Txt>
                  {(() => {
                    const items = [
                      { label: 'Giving', pct: breakdown.givingPct, color: t.giving },
                      { label: 'Needs', pct: breakdown.needsPct, color: t.need },
                      { label: 'Wants', pct: breakdown.wantsPct, color: t.want },
                      { label: 'Savings', pct: breakdown.savingsPct, color: t.savings },
                    ]
                    return (
                      <>
                        <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: t.surface, marginBottom: 16 }}>
                          {items.map((x) => <View key={x.label} style={{ width: `${x.pct}%`, backgroundColor: x.color }} />)}
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          {items.map((x) => (
                            <View key={x.label} style={{ alignItems: 'center', gap: 4 }}>
                              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: x.color }} />
                              <Txt weight="bold" size={18}>{x.pct}%</Txt>
                              <Txt size={12} color={t.secondary}>{x.label}</Txt>
                            </View>
                          ))}
                        </View>
                      </>
                    )
                  })()}
                </Card>
              </View>
            </View>
          )}
        </>
      )}
      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filters">
        <FilterGroup label="Type">
          {FILTER_TYPES.map((x) => (
            <Choice key={x} label={EXPENSE_TYPE_LABELS[x]} active={filters.type === x} onPress={() => setFilters({ ...filters, type: filters.type === x ? null : x })} />
          ))}
        </FilterGroup>
        <FilterGroup label="Payment Method">
          {PAYMENT_METHODS.map((x) => {
            const Icon = PAY_ICON[x]
            return <Choice key={x} label={PAYMENT_METHOD_LABELS[x]} icon={<Icon size={15} color={t.secondary} />} active={filters.paymentMethod === x} onPress={() => setFilters({ ...filters, paymentMethod: filters.paymentMethod === x ? null : x })} />
          })}
        </FilterGroup>
        <FilterGroup label="Category">
          {m.categories.filter((c) => !c.archived).map((c) => (
            <Choice key={c.id} label={c.name} icon={<CategoryBadgeIcon category={c} color={t.secondary} size={15} />} active={filters.categoryId === c.id} onPress={() => setFilters({ ...filters, categoryId: filters.categoryId === c.id ? null : c.id })} />
          ))}
        </FilterGroup>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button variant="secondary" title="Clear" onPress={() => setFilters(NO_FILTERS)} style={{ flex: 1 }} />
          <Button title="Apply" onPress={() => setFilterOpen(false)} style={{ flex: 1 }} />
        </View>
      </Sheet>
    </Screen>
  )
}

/* ------------------------------------------------------------------ Parts */

function PaymentMethods({ pay }: { pay: { method: PaymentMethod; amount: number }[] }) {
  const t = useTheme()
  if (pay.length === 0) return null
  const max = Math.max(...pay.map((b) => b.amount)) || 1
  return (
    <Card>
      <Txt weight="semibold" size={17} style={{ marginBottom: 16 }}>Payment methods</Txt>
      <View style={{ gap: 16 }}>
        {pay.map((b, i) => {
          const Icon = PAY_ICON[b.method]
          return (
            <View key={b.method}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon size={14} color={t.text} />
                  <Txt weight="medium" size={14}>{PAYMENT_METHOD_LABELS[b.method]}</Txt>
                </View>
                <Txt size={13} color={t.secondary} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(b.amount)}</Txt>
              </View>
              <Meter pct={(b.amount / max) * 100} color={t.chart[i % t.chart.length]} />
            </View>
          )
        })}
      </View>
    </Card>
  )
}

function Necessary({ list }: { list: import('@shared/types').Expense[] }) {
  const t = useTheme()
  const sum = (xs: typeof list) => xs.reduce((s, e) => s + e.amount, 0)
  const yes = sum(list.filter((e) => e.pleasesGod === true))
  const no = sum(list.filter((e) => e.pleasesGod === false))
  const unanswered = sum(list.filter((e) => e.pleasesGod === undefined))
  const answered = yes + no
  const total = yes + no + unanswered || 1
  return (
    <Card>
      <Txt weight="semibold" size={17}>Necessary spending</Txt>
      <Txt size={12} color={t.tertiary} style={{ marginBottom: 16 }}>What you said about each expense this month</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
        <Txt weight="bold" size={28}>{answered > 0 ? `${Math.round((yes / answered) * 100)}%` : '—'}</Txt>
        <Txt size={14} color={t.secondary} style={{ flex: 1 }}>of answered spending was necessary</Txt>
      </View>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: t.surface, marginBottom: 12 }}>
        <View style={{ width: `${(yes / total) * 100}%`, backgroundColor: t.positive }} />
        <View style={{ width: `${(no / total) * 100}%`, backgroundColor: t.danger }} />
      </View>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Check size={15} color={t.positive} strokeWidth={2.6} /><Txt weight="medium" size={13} color={t.positive}>Necessary</Txt></View>
          <Txt size={13}>{formatCurrency(yes)}</Txt>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><X size={15} color={t.danger} strokeWidth={2.6} /><Txt weight="medium" size={13} color={t.danger}>Not necessary</Txt></View>
          <Txt size={13}>{formatCurrency(no)}</Txt>
        </View>
        {unanswered > 0 && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt size={13} color={t.tertiary}>Not answered (older expenses)</Txt>
            <Txt size={13} color={t.tertiary}>{formatCurrency(unanswered)}</Txt>
          </View>
        )}
      </View>
    </Card>
  )
}
