import { Pressable, View } from 'react-native'
import { format, parseISO } from 'date-fns'
import { ArrowDownLeft } from 'lucide-react-native'
import { resolveIcon } from '@shared/lib/emojiIcons'
import { formatCurrency } from '@shared/lib/currency'
import type { Category, Expense, Income } from '@shared/types'
import { Txt } from '@/components/ui'
import { useTheme } from '@/theme'

/** A category's icon in a round frosted chip (the same icons as the web app). */
export function CategoryBadge({ category, size = 42 }: { category?: Category; size?: number }) {
  const t = useTheme()
  const Icon = resolveIcon(category?.icon, category?.name) as unknown as typeof ArrowDownLeft
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface }}>
      <Icon size={size * 0.42} color={t.secondary} strokeWidth={1.7} />
    </View>
  )
}

export type Txn = { kind: 'expense'; row: Expense } | { kind: 'income'; row: Income }

/** One transaction line: icon, what it was, when, and the amount. */
export function TransactionRow({ txn, byId, onPress }: { txn: Txn; byId: Map<string, Category>; onPress?: () => void }) {
  const t = useTheme()
  const isIncome = txn.kind === 'income'
  const category = isIncome ? undefined : byId.get(txn.row.categoryId)
  const parent = category?.parentId ? byId.get(category.parentId) : undefined
  const title = isIncome ? txn.row.source || 'Income' : category?.name ?? 'Expense'
  const sub = [format(parseISO(txn.row.date), 'd MMM'), txn.row.notes || parent?.name].filter(Boolean).join(' · ')
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`${title}, ${isIncome ? 'received' : 'spent'} ${formatCurrency(txn.row.amount)}, ${sub}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
      {isIncome ? (
        <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accentSoft }}>
          <ArrowDownLeft size={18} color={t.positive} strokeWidth={1.8} />
        </View>
      ) : (
        <CategoryBadge category={category} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt weight="medium" size={15} numberOfLines={1}>{title}</Txt>
        <Txt size={12.5} color={t.tertiary} numberOfLines={1}>{sub}</Txt>
      </View>
      <Txt weight="semibold" size={15} color={isIncome ? t.positive : t.text} style={{ fontVariant: ['tabular-nums'] }}>
        {isIncome ? '+' : '−'}
        {formatCurrency(txn.row.amount)}
      </Txt>
    </Pressable>
  )
}
