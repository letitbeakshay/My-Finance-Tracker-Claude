import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { format, parseISO } from 'date-fns'
import { ChevronRight, HandHeart } from 'lucide-react-native'
import { formatCurrency } from '@shared/lib/currency'
import { loanStats, type LoanStats } from '@shared/lib/loanMath'
import { VERSES } from '@shared/lib/scripture'
import type { Loan } from '@shared/types'
import { Card, Txt } from '@/components/ui'
import { Meter } from '@/components/kit'
import { LoanForm } from '@/components/LoanForm'
import { SoftPill } from '@/components/section'
import { useTheme } from '@/theme'

type Row = { loan: Loan; stats: LoanStats }

/** Loans, as on the web: smallest balance first (the snowball), with "Becoming debt-free" on the Loans section. */
export function LoansPanel({ loans, showDebtFree, limit, onViewAll, startAdding }: { loans: Loan[]; showDebtFree?: boolean; limit?: number; onViewAll?: () => void; startAdding?: boolean }) {
  const t = useTheme()
  const [adding, setAdding] = useState(!!startAdding)
  const rows: Row[] = loans.map((loan) => ({ loan, stats: loanStats(loan) }))
  const open = rows.filter((r) => !r.loan.closed && r.loan.kind === 'borrowed').sort((a, b) => a.stats.outstanding - b.stats.outstanding)
  const rest = rows.filter((r) => !open.includes(r)).sort((a, b) => Number(a.loan.closed) - Number(b.loan.closed))
  const sorted = [...open, ...rest]
  const shown = limit ? sorted.slice(0, limit) : sorted
  const more = limit ? Math.max(0, sorted.length - limit) : 0
  const rank = new Map(open.map((r, i) => [r.loan.id, i + 1]))
  const first = open[0]

  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <View>
          <Txt weight="semibold" size={16}>Loans</Txt>
          {open.length > 1 && <Txt size={12} color={t.tertiary}>Smallest balance first</Txt>}
        </View>
        <SoftPill label="+ Add" onPress={() => setAdding(true)} />
      </View>

      {sorted.length === 0 ? (
        <Txt size={14} color={t.secondary} style={{ textAlign: 'center', paddingVertical: 16 }}>No loans tracked yet.</Txt>
      ) : (
        <View style={{ gap: 4 }}>
          {first && open.length > 1 && first.stats.emi > 0 && (
            <View style={{ borderRadius: 16, backgroundColor: t.accentSoft, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 8 }}>
              <Txt size={13} color={t.accentInk} style={{ lineHeight: 18 }}>
                Clear <Txt weight="bold" size={13} color={t.accentInk}>{first.loan.name}</Txt> first
                {first.stats.payoffDate ? ` · by ${format(parseISO(first.stats.payoffDate), 'MMM yyyy')}` : ''}
              </Txt>
              <Txt size={13} color={t.accentInk} style={{ opacity: 0.8, lineHeight: 18 }}>Then roll its {formatCurrency(Math.round(first.stats.emi))} EMI into the next loan.</Txt>
            </View>
          )}
          {shown.map(({ loan, stats }) => {
            const pct = loan.principal > 0 ? Math.min(100, (stats.principalPaid / loan.principal) * 100) : 0
            const n = rank.get(loan.id)
            const meta = loan.closed
              ? ['Closed']
              : [
                  loan.kind === 'lent' ? 'Owed to you' : null,
                  loan.emi ? `EMI ${formatCurrency(loan.emi)}` : null,
                  loan.nextDueDate ? `Due ${format(parseISO(loan.nextDueDate), 'd MMM')}` : null,
                  stats.remainingEmis != null ? `${stats.remainingEmis} left` : null,
                ].filter(Boolean)
            return (
              <Pressable key={loan.id} onPress={() => router.push({ pathname: '/loans/[id]', params: { id: loan.id } })} accessibilityRole="button" style={({ pressed }) => ({ paddingVertical: 10, opacity: loan.closed ? 0.5 : pressed ? 0.7 : 1 })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                    {n ? (
                      <View style={{ width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: n === 1 ? t.positive : t.surface, borderWidth: n === 1 ? 0 : 1, borderColor: t.border }}>
                        <Txt weight="bold" size={11} color={n === 1 ? '#ffffff' : t.secondary}>{n}</Txt>
                      </View>
                    ) : null}
                    <Txt weight="medium" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{loan.name}</Txt>
                  </View>
                  <Txt weight="semibold" size={15} style={{ fontVariant: ['tabular-nums'] }}>{formatCurrency(stats.outstanding)}</Txt>
                </View>
                <Meter pct={pct} color={loan.kind === 'borrowed' ? t.want : t.need} height={6} />
                {meta.length > 0 && <Txt size={12} color={t.tertiary} style={{ marginTop: 6 }}>{meta.join(' · ')}</Txt>}
              </Pressable>
            )
          })}
        </View>
      )}
      {more > 0 && onViewAll && (
        <Pressable onPress={onViewAll} accessibilityRole="button" style={{ marginTop: 8, height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Txt weight="semibold" size={14} color={t.accentInk}>View all {sorted.length}</Txt>
          <ChevronRight size={16} color={t.accentInk} />
        </Pressable>
      )}
      {showDebtFree && <DebtFree open={open} />}
      {adding && <LoanForm onClose={() => setAdding(false)} />}
    </Card>
  )
}

/** Scripture on debt, where you stand, and practical ways to become debt-free sooner (the web's wording). */
function DebtFree({ open }: { open: Row[] }) {
  const t = useTheme()
  if (!open.length) return null
  const owed = open.reduce((s, r) => s + r.stats.outstanding, 0)
  const monthly = open.reduce((s, r) => s + r.stats.emi, 0)
  const interestLeft = open.reduce((s, r) => s + (r.stats.remainingInterest ?? 0), 0)
  const clears = open.map((r) => r.stats.payoffDate).filter((d): d is string => !!d).sort().at(-1)
  const dearest = [...open].filter((r) => (r.loan.interestRate ?? 0) > 0).sort((a, b) => (b.loan.interestRate ?? 0) - (a.loan.interestRate ?? 0))[0]
  const first = open[0]
  const tips = [
    first && first.stats.emi > 0
      ? `Pay the minimum on every loan, and put every spare rupee on ${first.loan.name}. When it is cleared, add its ${formatCurrency(Math.round(first.stats.emi))} a month to the next one. This is the snowball, and each win keeps you going.`
      : 'Pay the minimum on every loan and put every spare rupee on the smallest one. When it is cleared, roll its EMI into the next.',
    dearest && (dearest.loan.interestRate ?? 0) >= 15
      ? `${dearest.loan.name} costs you ${dearest.loan.interestRate}% a year, the most of all. If you can, pay a little extra there too, or close it early: a card EMI usually charges a small foreclosure fee, so ask the bank first.`
      : 'Ask each lender what it costs to close early. A small fee is often far less than the interest you save.',
    'Give the first part to God and keep to your plan; then send every bonus, refund, gift or one-off income straight to the loan before it gets spent.',
    'Do not take new EMIs or card balances while you are paying these off. Each new one pushes your debt-free day further away.',
    'Trim the “want” spending you do not miss (eating out, shopping) and add that amount to the loan each month. Even a small, steady extra shortens the loan by months.',
    'Keep a small emergency fund so a surprise bill does not push you back onto a card.',
  ]
  const facts = [
    { label: 'Still owed', value: formatCurrency(Math.round(owed)) },
    { label: 'EMIs each month', value: formatCurrency(Math.round(monthly)) },
    { label: 'Interest still to pay', value: formatCurrency(interestLeft) },
    { label: 'Debt-free by', value: clears ? format(parseISO(clears), 'MMM yyyy') : '—' },
  ]
  return (
    <View style={{ marginTop: 20, borderRadius: 16, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, padding: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <HandHeart size={15} color={t.secondary} />
        <Txt weight="semibold" size={12} color={t.secondary}>Becoming debt-free</Txt>
      </View>
      <View style={{ marginTop: 12, gap: 8 }}>
        {[VERSES.oweNoOne, VERSES.borrower].map((v) => (
          <Txt key={v.ref} size={13} color={t.secondary} style={{ fontStyle: 'italic', lineHeight: 20 }}>
            “{v.text}” <Txt size={13} color={t.tertiary}>— {v.ref}</Txt>
          </Txt>
        ))}
      </View>
      <Txt size={14} style={{ marginTop: 12, lineHeight: 21 }}>Scripture warns us about debt and calls us to pay what we owe. This is not about shame: it is about being free to give, serve and trust God with your whole income.</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
        {facts.map((f) => (
          <View key={f.label} style={{ width: '48%', flexGrow: 1, borderRadius: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.border, paddingHorizontal: 12, paddingVertical: 10 }}>
            <Txt weight="medium" size={11} color={t.tertiary}>{f.label}</Txt>
            <Txt weight="bold" size={16} style={{ marginTop: 2, fontVariant: ['tabular-nums'] }}>{f.value}</Txt>
          </View>
        ))}
      </View>
      <Txt weight="semibold" size={12} color={t.secondary} style={{ marginTop: 20, marginBottom: 8 }}>Ways to close them sooner</Txt>
      <View style={{ gap: 10 }}>
        {tips.map((tip, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: t.accentSoft, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
              <Txt weight="bold" size={12} color={t.accentInk}>{i + 1}</Txt>
            </View>
            <Txt size={14} style={{ flex: 1, lineHeight: 21 }}>{tip}</Txt>
          </View>
        ))}
      </View>
    </View>
  )
}
