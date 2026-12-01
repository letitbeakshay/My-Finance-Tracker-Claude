import { useMemo, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { format, subDays } from 'date-fns'
import { ArrowDownLeft, ArrowUpRight, Check, X } from 'lucide-react-native'
import { expenseRepo, incomeRepo } from '@shared/db/repository'
import { getCurrency } from '@shared/lib/currency'
import type { Category, ExpenseType } from '@shared/types'
import { Button, Card, IconChip, Screen, Txt } from '@/components/ui'
import { CategoryBadge } from '@/components/rows'
import { Field } from '@/components/SignInScreen'
import { useMonth } from '@/lib/month'
import { FONT, RADIUS, useTheme } from '@/theme'
import { NO_OUTLINE } from '@/components/ui'

const TYPES: { value: ExpenseType; label: string }[] = [
  { value: 'need', label: 'Need' },
  { value: 'want', label: 'Want' },
  { value: 'savings', label: 'Savings' },
  { value: 'giving', label: 'Giving' },
]

/**
 * Add an expense or income. This first phone version keeps it to one screen: amount, category, type,
 * "Is this expense necessary?", a note and the day. It saves through the same code as the web app.
 */
export default function AddScreen() {
  const t = useTheme()
  const params = useLocalSearchParams<{ kind?: string; repeat?: string }>()
  const m = useMonth()
  const template = params.repeat ? m.expenses.find((e) => e.id === params.repeat) : undefined

  const [kind, setKind] = useState<'expense' | 'income'>(params.kind === 'income' ? 'income' : 'expense')
  const [amount, setAmount] = useState(template ? String(template.amount) : '')
  const [categoryId, setCategoryId] = useState<string | undefined>(template?.categoryId)
  const [type, setType] = useState<ExpenseType | undefined>(template?.type)
  const [necessary, setNecessary] = useState<boolean | undefined>(template?.pleasesGod)
  const [note, setNote] = useState(template?.notes ?? '')
  const [source, setSource] = useState('Salary')
  const [daysAgo, setDaysAgo] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const tops = useMemo(() => m.categories.filter((c) => !c.parentId && !c.archived).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)), [m.categories])
  const selected = categoryId ? m.byId.get(categoryId) : undefined
  const parentId = selected?.parentId ?? selected?.id
  const children = useMemo(() => (parentId ? m.categories.filter((c) => c.parentId === parentId && !c.archived) : []), [m.categories, parentId])
  const value = Number(amount.replace(/,/g, ''))

  function pickCategory(c: Category) {
    setCategoryId(c.id)
    const suggested = c.defaultType ?? (c.parentId ? m.byId.get(c.parentId)?.defaultType : undefined)
    if (suggested) setType(suggested)
  }

  async function save() {
    setError(null)
    if (!(value > 0)) return setError('Enter an amount.')
    const date = format(subDays(new Date(), daysAgo), 'yyyy-MM-dd')
    setBusy(true)
    try {
      if (kind === 'income') {
        await incomeRepo.add({ amount: value, source: source.trim() || 'Income', date, notes: note.trim() || undefined })
      } else {
        if (!categoryId) throw { friendly: 'Pick a category.' }
        if (!type) throw { friendly: 'Pick a type: need, want, savings or giving.' }
        await expenseRepo.add({
          amount: value,
          categoryId,
          type,
          paymentMethod: template?.paymentMethod ?? 'upi',
          accountId: template?.accountId,
          notes: note.trim() || undefined,
          pleasesGod: necessary,
          date,
        })
      }
      router.back()
    } catch (e) {
      setError((e as { friendly?: string }).friendly ?? 'Could not save. Check your internet and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen bottomSpace={false} maxWidth={620}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 18 }}>
          <IconChip label="Close" onPress={() => router.back()}>
            <X size={19} color={t.text} strokeWidth={1.8} />
          </IconChip>
          <Txt size={22} style={{ flex: 1, textAlign: 'center', letterSpacing: -0.4 }}>{kind === 'income' ? 'Add income' : 'Add expense'}</Txt>
          <View style={{ width: 44 }} />
        </View>

        {/* Expense / Income */}
        <View style={{ flexDirection: 'row', padding: 4, borderRadius: RADIUS.pill, backgroundColor: t.surface, marginBottom: 22 }}>
          {(['expense', 'income'] as const).map((k) => (
            <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="tab" accessibilityState={{ selected: kind === k }} style={{ flex: 1, height: 44, borderRadius: RADIUS.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: kind === k ? t.primary : 'transparent' }}>
              {k === 'expense' ? <ArrowUpRight size={16} color={kind === k ? t.onPrimary : t.secondary} /> : <ArrowDownLeft size={16} color={kind === k ? t.onPrimary : t.secondary} />}
              <Txt weight="semibold" size={15} color={kind === k ? t.onPrimary : t.secondary}>{k === 'expense' ? 'Expense' : 'Income'}</Txt>
            </Pressable>
          ))}
        </View>

        {/* Amount */}
        <View style={{ alignItems: 'center', marginBottom: 22 }}>
          <Txt size={13} color={t.tertiary}>Amount</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
            <Txt size={34} color={t.tertiary}>{getCurrency().symbol.trim()}</Txt>
            <TextInput
              value={amount}
              onChangeText={(v) => setAmount(v.replace(/[^0-9.,]/g, ''))}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={t.tertiary}
              autoFocus={!template}
              accessibilityLabel="Amount"
              style={[{ fontFamily: FONT.medium, fontSize: 56, letterSpacing: -2, color: t.text, minWidth: 60, maxWidth: 280, textAlign: 'center', paddingVertical: 0 }, NO_OUTLINE]}
            />
          </View>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16 }} scrollEnabled={false}>
          {kind === 'expense' ? (
            <>
              <Card>
                <Txt size={13} color={t.secondary} style={{ marginBottom: 12 }}>Category</Txt>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {tops.map((c) => (
                    <Choice key={c.id} label={c.name} active={parentId === c.id} onPress={() => pickCategory(c)} icon={<CategoryBadge category={c} size={28} />} />
                  ))}
                </View>
                {children.length > 0 && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderColor: t.border }}>
                    {children.map((c) => (
                      <Choice key={c.id} label={c.name} active={categoryId === c.id} onPress={() => pickCategory(c)} />
                    ))}
                  </View>
                )}
              </Card>
              <Card>
                <Txt size={13} color={t.secondary} style={{ marginBottom: 12 }}>Type</Txt>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {TYPES.map((x) => (
                    <Choice key={x.value} label={x.label} active={type === x.value} onPress={() => setType(x.value)} />
                  ))}
                </View>
                <Txt size={13} color={t.secondary} style={{ marginTop: 18, marginBottom: 12 }}>Is this expense necessary?</Txt>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Choice label="Yes" active={necessary === true} onPress={() => setNecessary(true)} />
                  <Choice label="No" active={necessary === false} onPress={() => setNecessary(false)} />
                </View>
              </Card>
            </>
          ) : (
            <Card>
              <Field label="Where it came from" value={source} onChangeText={setSource} placeholder="Salary" />
            </Card>
          )}

          <Card>
            <Field label="Note" value={note} onChangeText={setNote} placeholder="What was it for? (optional)" />
            <Txt size={13} color={t.secondary} style={{ marginTop: 16, marginBottom: 10 }}>Day</Txt>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[0, 1, 2].map((d) => (
                <Choice key={d} label={d === 0 ? 'Today' : d === 1 ? 'Yesterday' : format(subDays(new Date(), d), 'EEE d MMM')} active={daysAgo === d} onPress={() => setDaysAgo(d)} />
              ))}
            </View>
          </Card>

          {error && <Txt size={14} color={t.danger} style={{ textAlign: 'center' }}>{error}</Txt>}
          <Button variant="gradient" title={kind === 'income' ? 'Save income' : 'Save expense'} onPress={save} loading={busy} icon={<Check size={18} color="#ffffff" />} />
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  )
}

function Choice({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon?: React.ReactNode }) {
  const t = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingLeft: icon ? 6 : 14, paddingRight: 14, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: active ? t.accent : t.border, backgroundColor: active ? t.accentSoft : t.scheme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.8)', opacity: pressed ? 0.8 : 1 })}
    >
      {icon}
      <Txt weight={active ? 'semibold' : 'medium'} size={14} color={active ? t.accentInk : t.text}>{label}</Txt>
    </Pressable>
  )
}
