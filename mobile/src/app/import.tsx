import { useMemo, useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import { format, parseISO } from 'date-fns'
import { Check, FileUp, X } from 'lucide-react-native'
import { expenseRepo, incomeRepo } from '@shared/db/repository'
import { useIncomes, usePaymentAccounts } from '@shared/hooks/useLiveData'
import { buildTree } from '@shared/lib/categoryTree'
import { formatCurrency } from '@shared/lib/currency'
import { loadImportedRefs, loadLearned, parsePages, saveImportedRefs, saveLearned, suggestFor, type StatementTxn } from '@shared/lib/statementImport'
import type { ExpenseType } from '@shared/types'
import { Button, Card, Screen, Txt } from '@/components/ui'
import { BackHeader, Choice, ChoiceRow, Empty, Label, Sheet, goBack } from '@/components/kit'
import { usePdfReader } from '@/components/PdfReader'
import { useMonth } from '@/lib/month'
import { useTheme } from '@/theme'

interface Line {
  txn: StatementTxn
  include: boolean
  categoryId: string
  pleasesGod?: boolean
  type: ExpenseType
  duplicate: boolean
}

const TYPES: { value: ExpenseType; label: string }[] = [
  { value: 'need', label: 'Need' },
  { value: 'want', label: 'Want' },
  { value: 'savings', label: 'Savings' },
  { value: 'giving', label: 'Giving' },
]

/**
 * Bring in a bank statement (PDF): every transaction is listed to check, with a first guess at the category
 * from what you chose before. Ones already in the app start unticked. The file is read on this device only.
 */
export default function ImportScreen() {
  const t = useTheme()
  const m = useMonth()
  const incomes = useIncomes()
  const accounts = usePaymentAccounts()
  const reader = usePdfReader()
  const [lines, setLines] = useState<Line[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [accountId, setAccountId] = useState<string | undefined>()
  const [busy, setBusy] = useState<'reading' | 'saving' | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState<number | null>(null)
  const [picking, setPicking] = useState<number | null>(null)

  const banks = useMemo(() => (accounts ?? []).filter((a) => a.type === 'bank_account'), [accounts])
  const account = accountId ?? banks[0]?.id
  const choices = useMemo(() => buildTree(m.categories.filter((c) => !c.archived)).flatMap((n) => [n.category, ...n.children]), [m.categories])

  async function pick() {
    setError('')
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, base64: true })
    if (res.canceled || !res.assets[0]) return
    const asset = res.assets[0]
    setBusy('reading')
    try {
      let base64: string
      if (Platform.OS === 'web') {
        base64 = asset.base64 ?? asset.uri.split(',')[1] ?? ''
        if (!base64 && asset.file) base64 = btoa(String.fromCharCode(...new Uint8Array(await asset.file.arrayBuffer())))
      } else {
        base64 = await new File(asset.uri).base64()
      }
      const { txns } = parsePages(await reader.read(base64))
      if (!txns.length) throw new Error('empty')
      const learned = loadLearned()
      const seen = loadImportedRefs()
      for (const r of [...m.expenses, ...(incomes ?? [])]) if (r.bankRef) seen.add(r.bankRef)
      const have = new Set(m.expenses.map((e) => `${e.date}|${Math.round(e.amount * 100)}|d`))
      for (const i of incomes ?? []) have.add(`${i.date}|${Math.round(i.amount * 100)}|c`)
      setFileName(asset.name)
      setLines(
        txns.map((tx) => {
          const s = tx.direction === 'debit' ? suggestFor(tx, m.categories, learned) : undefined
          const cat = s ? m.byId.get(s.categoryId) : undefined
          const duplicate = (!!tx.ref && seen.has(tx.ref)) || have.has(`${tx.date}|${Math.round(tx.amount * 100)}|${tx.direction === 'debit' ? 'd' : 'c'}`)
          return { txn: tx, include: tx.direction === 'debit' && !duplicate, categoryId: s?.categoryId ?? '', pleasesGod: s?.pleasesGod, type: s?.type ?? cat?.defaultType ?? 'need', duplicate }
        }),
      )
    } catch {
      setError('I could not read transactions from that file. Use the PDF e-statement downloaded from your bank app.')
    } finally {
      setBusy(null)
    }
  }

  const patch = (i: number, p: Partial<Line>) => setLines((ls) => ls && ls.map((l, k) => (k === i ? { ...l, ...p } : l)))
  const chosen = (lines ?? []).filter((l) => l.include)
  const missing = chosen.filter((l) => l.txn.direction === 'debit' && (!l.categoryId || l.pleasesGod === undefined)).length
  const total = chosen.filter((l) => l.txn.direction === 'debit').reduce((s, l) => s + l.txn.amount, 0)

  async function save() {
    if (!lines || missing) return
    setBusy('saving')
    setError('')
    try {
      const learnedOut: Parameters<typeof saveLearned>[0] = []
      let n = 0
      for (const l of chosen) {
        const tx = l.txn
        if (tx.direction === 'credit') {
          await incomeRepo.add({ amount: tx.amount, source: tx.name, accountId: account, date: tx.date, notes: tx.note || undefined, bankRef: tx.ref || undefined })
        } else {
          await expenseRepo.add({
            amount: tx.amount,
            categoryId: l.categoryId,
            type: l.type,
            paymentMethod: tx.method,
            accountId: account,
            notes: [tx.name, tx.note].filter(Boolean).join(' · '),
            pleasesGod: l.pleasesGod,
            reimbursed: m.byId.get(l.categoryId)?.reimbursable ? false : undefined,
            date: tx.date,
            bankRef: tx.ref || undefined,
            source: 'bank_sync',
          })
          const learned = { categoryId: l.categoryId, pleasesGod: l.pleasesGod, type: l.type }
          learnedOut.push({ name: tx.name, note: tx.note, learned })
          if (tx.note) learnedOut.push({ name: tx.name, note: '', learned })
        }
        n++
      }
      saveLearned(learnedOut)
      saveImportedRefs(chosen.map((l) => l.txn.ref).filter(Boolean))
      setDone(n)
      setLines(null)
    } catch {
      setError('Some entries could not be saved. Check your internet; the ones saved will show as already added if you try again.')
    } finally {
      setBusy(null)
    }
  }

  const pickingLine = picking !== null && lines ? lines[picking] : null

  return (
    <Screen maxWidth={860}>
      {reader.element}
      <BackHeader title="Import statement" />

      {done !== null ? (
        <Card>
          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 10 }}>
            <Check size={34} color={t.positive} />
            <Txt weight="semibold" size={18}>{done} {done === 1 ? 'entry' : 'entries'} added</Txt>
            <Txt size={14} color={t.secondary} style={{ textAlign: 'center' }}>Next time, the same shops start with the category you picked.</Txt>
          </View>
          <Button title="Done" onPress={goBack} style={{ marginTop: 14 }} />
        </Card>
      ) : !lines ? (
        <Card>
          <Txt size={15} color={t.secondary} style={{ lineHeight: 22 }}>
            Pick the PDF e-statement from your bank app. Every transaction is listed for you to check before anything is added. The file stays on this device.
          </Txt>
          {banks.length > 1 && (
            <View style={{ marginTop: 16 }}>
              <Txt size={13} color={t.secondary} style={{ marginBottom: 10 }}>Which account is this statement for?</Txt>
              <ChoiceRow>
                {banks.map((a) => (
                  <Choice key={a.id} label={a.label} active={account === a.id} onPress={() => setAccountId(a.id)} />
                ))}
              </ChoiceRow>
            </View>
          )}
          {error ? <Txt size={14} color={t.danger} style={{ marginTop: 12 }}>{error}</Txt> : null}
          <Button variant="gradient" title={busy === 'reading' ? 'Reading…' : 'Choose a PDF'} loading={busy === 'reading'} onPress={pick} icon={<FileUp size={18} color={t.onPrimary} />} style={{ marginTop: 18 }} />
        </Card>
      ) : (
        <>
          <Label>{fileName} · {lines.length} transactions · {chosen.length} ticked · {formatCurrency(total)} spent</Label>
          <Card padded={false}>
            {lines.length === 0 && <Empty>No transactions found.</Empty>}
            {lines.map((l, i) => {
              const debit = l.txn.direction === 'debit'
              const cat = m.byId.get(l.categoryId)
              const needs = l.include && debit && (!l.categoryId || l.pleasesGod === undefined)
              return (
                <View key={`${l.txn.ref}-${i}`} style={{ flexDirection: 'row', gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderColor: t.border, opacity: l.include ? 1 : 0.55 }}>
                  <Pressable onPress={() => patch(i, { include: !l.include })} accessibilityRole="checkbox" accessibilityState={{ checked: l.include }} hitSlop={8} style={{ width: 26, height: 26, borderRadius: 8, marginTop: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: l.include ? t.accent : 'transparent', borderWidth: l.include ? 0 : 1.5, borderColor: t.border }}>
                    {l.include && <Check size={16} color="#ffffff" strokeWidth={2.6} />}
                  </Pressable>
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Txt weight="medium" size={15} numberOfLines={1}>{l.txn.name || 'Transaction'}</Txt>
                        <Txt size={12} color={t.tertiary} numberOfLines={1}>{[format(parseISO(l.txn.date), 'd MMM'), l.txn.note, l.duplicate ? 'already added' : ''].filter(Boolean).join(' · ')}</Txt>
                      </View>
                      <Txt weight="semibold" size={15} color={debit ? t.text : t.positive}>{debit ? '−' : '+'}{formatCurrency(l.txn.amount)}</Txt>
                    </View>
                    {l.include && debit && (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        <Choice label={cat ? cat.name : 'Pick category'} active={!!cat} onPress={() => setPicking(i)} />
                        <Choice label="Necessary" active={l.pleasesGod === true} onPress={() => patch(i, { pleasesGod: true })} icon={<View style={{ paddingLeft: 6 }}><Check size={14} color={t.positive} /></View>} />
                        <Choice label="Not" active={l.pleasesGod === false} onPress={() => patch(i, { pleasesGod: false })} icon={<View style={{ paddingLeft: 6 }}><X size={14} color={t.danger} /></View>} />
                      </View>
                    )}
                    {needs && <Txt size={12} color={t.warning}>Pick a category and answer “necessary?”</Txt>}
                  </View>
                </View>
              )
            })}
          </Card>
          {error ? <Txt size={14} color={t.danger} style={{ marginTop: 12 }}>{error}</Txt> : null}
          <View style={{ gap: 10, marginTop: 16 }}>
            <Button variant="gradient" title={missing ? `${missing} still to fill in` : `Add ${chosen.length} ${chosen.length === 1 ? 'entry' : 'entries'}`} disabled={!!missing || !chosen.length} loading={busy === 'saving'} onPress={save} />
            <Button variant="secondary" title="Choose another file" onPress={() => setLines(null)} />
          </View>
        </>
      )}

      {pickingLine && (
        <Sheet open onClose={() => setPicking(null)} title={pickingLine.txn.name || 'Category'}>
          <ChoiceRow>
            {choices.map((c) => (
              <Choice
                key={c.id}
                label={c.parentId ? `${m.byId.get(c.parentId)?.name ?? ''} › ${c.name}` : c.name}
                active={pickingLine.categoryId === c.id}
                onPress={() => {
                  patch(picking!, { categoryId: c.id, type: c.defaultType ?? (c.parentId ? m.byId.get(c.parentId)?.defaultType : undefined) ?? pickingLine.type })
                  setPicking(null)
                }}
              />
            ))}
          </ChoiceRow>
          <Txt size={13} color={t.secondary}>Type</Txt>
          <ChoiceRow>
            {TYPES.map((x) => (
              <Choice key={x.value} label={x.label} active={pickingLine.type === x.value} onPress={() => patch(picking!, { type: x.value })} />
            ))}
          </ChoiceRow>
        </Sheet>
      )}
    </Screen>
  )
}
