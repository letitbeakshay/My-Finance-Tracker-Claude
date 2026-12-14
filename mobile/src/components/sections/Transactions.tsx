import { useMemo, useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { format, isSameMonth, parseISO } from 'date-fns'
import { ArrowDownLeft, Check, FileUp, X } from 'lucide-react-native'
import { usePaymentAccounts } from '@shared/hooks/useLiveData'
import { categoryPath } from '@shared/lib/categoryTree'
import { formatCurrency } from '@shared/lib/currency'
import { PAYMENT_METHOD_LABELS } from '@shared/types'
import { Card, NO_OUTLINE, Txt } from '@/components/ui'
import { Choice } from '@/components/kit'
import { CategoryBadgeIcon } from '@/components/home'
import { useMonth } from '@/lib/month'
import { FONT, useTheme } from '@/theme'

export type TxnFilter = 'all' | 'expense' | 'income'

interface Row {
  key: string
  kind: 'expense' | 'income'
  id: string
  date: string
  createdAt: number
  title: string
  note?: string
  account: string
  pleasesGod?: boolean
  amount: number
  category?: import('@shared/types').Category
}

/**
 * The month's transactions, as on the web: a card with search, "Import statement", the All / Expenses / Income
 * chips (Transactions only), and one line per entry. Tap a line to change or delete it.
 */
export function TransactionsSection({ month, fixed, title }: { month: Date; fixed?: TxnFilter; title: string }) {
  const t = useTheme()
  const m = useMonth(month)
  const accounts = usePaymentAccounts()
  const [chosen, setChosen] = useState<TxnFilter>('all')
  const [search, setSearch] = useState('')
  const filter = fixed ?? chosen

  const rows = useMemo(() => {
    const accountLabel = new Map((accounts ?? []).map((a) => [a.id, a.label]))
    const all: Row[] = []
    // Every expense of the month, reimbursable ones too (the web lists them all here).
    for (const e of m.expenses) {
      if (!isSameMonth(parseISO(e.date), month)) continue
      const category = m.byId.get(e.categoryId)
      all.push({ key: `e:${e.id}`, kind: 'expense', id: e.id, date: e.date, createdAt: e.createdAt, title: categoryPath(category, m.byId), note: e.notes, account: (e.accountId && accountLabel.get(e.accountId)) || PAYMENT_METHOD_LABELS[e.paymentMethod], pleasesGod: e.pleasesGod, amount: e.amount, category })
    }
    for (const i of m.monthIncomes) {
      all.push({ key: `i:${i.id}`, kind: 'income', id: i.id, date: i.date, createdAt: i.createdAt, title: i.source, note: i.notes, account: (i.accountId && accountLabel.get(i.accountId)) || '—', amount: i.amount })
    }
    const q = search.trim().toLowerCase()
    return all
      .filter((r) => filter === 'all' || r.kind === filter)
      .filter((r) => !q || `${r.title} ${r.note ?? ''} ${r.account}`.toLowerCase().includes(q))
      .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
  }, [m.expenses, m.monthIncomes, m.byId, accounts, month, filter, search])

  return (
    <Card padded={false}>
      <View style={{ padding: 20, paddingBottom: 16, gap: 12 }}>
        <Txt weight="bold" size={18}>{title}</Txt>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search"
            placeholderTextColor={t.tertiary}
            accessibilityLabel="Search"
            style={[NO_OUTLINE, { flex: 1, minWidth: 0, height: 44, borderRadius: 999, paddingHorizontal: 16, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, fontFamily: FONT.regular, fontSize: 16, color: t.text }]}
          />
          <Pressable onPress={() => router.push('/import')} accessibilityRole="button" style={({ pressed }) => ({ height: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.8 : 1 })}>
            <FileUp size={16} color={t.text} />
            <Txt weight="medium" size={15}>Import statement</Txt>
          </Pressable>
        </View>
        {!fixed && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Choice label="All" active={filter === 'all'} onPress={() => setChosen('all')} />
            <Choice label="Expenses" active={filter === 'expense'} onPress={() => setChosen('expense')} />
            <Choice label="Income" active={filter === 'income'} onPress={() => setChosen('income')} />
          </View>
        )}
      </View>

      {rows.length === 0 ? (
        <Txt size={15} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 56 }}>{m.loading ? 'Loading…' : 'Nothing here for this month.'}</Txt>
      ) : (
        rows.map((r, i) => (
          <Pressable
            key={r.key}
            onPress={() => router.push({ pathname: '/add', params: r.kind === 'income' ? { incomeId: r.id } : { id: r.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${r.title}, ${r.kind === 'income' ? 'received' : 'spent'} ${formatCurrency(r.amount)}, ${format(parseISO(r.date), 'd MMM')}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: t.border, backgroundColor: pressed ? t.surface : 'transparent' })}
          >
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
              {r.kind === 'income' ? <ArrowDownLeft size={20} color={t.positive} /> : <CategoryBadgeIcon category={r.category} color={t.secondary} />}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Txt weight="medium" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{r.title}</Txt>
                {r.pleasesGod === true && <Check size={14} strokeWidth={2.6} color={t.positive} accessibilityLabel="Necessary" />}
                {r.pleasesGod === false && <X size={14} strokeWidth={2.6} color={t.danger} accessibilityLabel="Not necessary" />}
              </View>
              <Txt size={13} color={t.tertiary} numberOfLines={1}>{[format(parseISO(r.date), 'd MMM'), r.account === '—' ? '' : r.account, r.note].filter(Boolean).join(' · ')}</Txt>
            </View>
            <Txt weight="semibold" size={15} color={r.kind === 'income' ? t.positive : t.text} style={{ fontVariant: ['tabular-nums'] }}>
              {r.kind === 'income' ? '+' : '−'}
              {formatCurrency(r.amount)}
            </Txt>
          </Pressable>
        ))
      )}
    </Card>
  )
}
