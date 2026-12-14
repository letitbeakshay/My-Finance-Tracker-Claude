import { useMemo, useRef, useState, type ComponentRef } from 'react'
import { Platform, Text, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { format, parse } from 'date-fns'
import { captureRef } from 'react-native-view-shot'
import * as Sharing from 'expo-sharing'
import { Image as ImageIcon, Share2 } from 'lucide-react-native'
import { useLoans, useReflections } from '@shared/hooks/useLiveData'
import { categoryBreakdown } from '@shared/lib/analytics'
import { APP_NAME } from '@shared/lib/config'
import { formatCurrency } from '@shared/lib/currency'
import { personalOnly, reimbursableIds } from '@shared/lib/reimbursement'
import { VERSES } from '@shared/lib/scripture'
import { buildReport, debtSummary, monthPlan } from '@shared/lib/stewardship'
import { Button, HeroFill, Screen, Txt } from '@/components/ui'
import { BackHeader, MonthNav, notify, shareText } from '@/components/kit'
import { useAuth } from '@/lib/auth'
import { useMonth } from '@/lib/month'
import { FONT, useTheme } from '@/theme'

/**
 * The month's report, to share with a spouse, mentor or pastor: as a picture on phones, or as text anywhere.
 * The card has fixed light colours so the picture looks the same in dark mode.
 */
export default function ReportScreen() {
  const t = useTheme()
  const params = useLocalSearchParams<{ month?: string }>()
  const [month, setMonth] = useState(() => (params.month ? parse(`${params.month}-01`, 'yyyy-MM-dd', new Date()) : new Date()))
  const m = useMonth(month)
  const loans = useLoans()
  const reflections = useReflections()
  const { name } = useAuth()
  const card = useRef<ComponentRef<typeof View>>(null)
  const [busy, setBusy] = useState(false)

  const own = useMemo(() => personalOnly(m.expenses, reimbursableIds(m.categories)), [m.expenses, m.categories])
  const plan = useMemo(() => (m.settings ? monthPlan(own, m.allIncomes, month, m.settings) : null), [own, m.allIncomes, month, m.settings])
  const owed = useMemo(() => debtSummary(loans ?? []).owed, [loans])
  const reflection = reflections?.find((r) => r.id === format(month, 'yyyy-MM'))

  const top = useMemo(() => {
    const grouped = new Map<string, number>()
    for (const { categoryId, amount } of categoryBreakdown(m.monthExpenses)) {
      const id = m.byId.get(categoryId)?.parentId ?? categoryId
      grouped.set(id, (grouped.get(id) ?? 0) + amount)
    }
    return [...grouped].sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [m.monthExpenses, m.byId])
  const topTotal = top.reduce((s, [, a]) => s + a, 0) || 1
  const spent = m.monthExpenses.filter((e) => e.type === 'need' || e.type === 'want').reduce((s, e) => s + e.amount, 0)
  const income = plan?.income ?? 0

  async function sharePicture() {
    setBusy(true)
    try {
      const uri = await captureRef(card as unknown as Parameters<typeof captureRef>[0], { format: 'png', quality: 1, result: 'tmpfile' })
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share report' })
      else notify('Sharing is not available on this device')
    } catch {
      notify('Could not make the picture', 'Try sharing it as text instead.')
    } finally {
      setBusy(false)
    }
  }

  const ink = '#1f2a22'
  const soft = '#6b776e'
  const stat = (label: string, value: string, color = ink) => (
    <View style={{ flex: 1 }}>
      <Text style={{ fontFamily: FONT.semibold, fontSize: 11, color: soft }}>{label}</Text>
      <Text style={{ fontFamily: FONT.semibold, fontSize: 19, color, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  )

  return (
    <Screen maxWidth={620}>
      <BackHeader title="Monthly report" />
      <MonthNav month={month} onChange={setMonth} />

      <View ref={card} collapsable={false} style={{ borderRadius: 28, overflow: 'hidden', backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e4e4e8', alignSelf: 'center', width: '100%', maxWidth: 440 }}>
        <View style={{ padding: 22 }}>
          <HeroFill dark={false} />
          <View style={{ zIndex: 1 }}>
            <Text style={{ fontFamily: FONT.medium, fontSize: 13, color: 'rgba(255,255,255,0.85)' }}>{APP_NAME}{name ? ` · ${name}` : ''}</Text>
            <Text style={{ fontFamily: FONT.semibold, fontSize: 24, color: '#ffffff', marginTop: 4 }}>{format(month, 'MMMM yyyy')}</Text>
          </View>
        </View>
        <View style={{ padding: 22, gap: 18 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {stat('Received', formatCurrency(income))}
            {stat('Lived on', formatCurrency(spent))}
            {stat(income - spent >= 0 ? 'Left' : 'Over', formatCurrency(Math.abs(income - spent)), income - spent >= 0 ? '#3b8a4d' : '#c04b3b')}
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {stat(`Gave · ${plan?.givenPct ?? 0}%`, formatCurrency(plan?.given ?? 0), '#9a7520')}
            {stat(`Saved · ${plan?.savedPct ?? 0}%`, formatCurrency(plan?.saved ?? 0), '#2e8e89')}
            {stat('Debt left', formatCurrency(owed))}
          </View>
          {top.length > 0 && (
            <View style={{ gap: 9 }}>
              <Text style={{ fontFamily: FONT.semibold, fontSize: 12, color: soft }}>Where it went</Text>
              {top.map(([id, amount]) => (
                <View key={id} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontFamily: FONT.regular, fontSize: 14, color: ink }}>{m.byId.get(id)?.name ?? 'Other'}</Text>
                    <Text style={{ fontFamily: FONT.semibold, fontSize: 14, color: ink }}>{formatCurrency(amount)}</Text>
                  </View>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: '#eef3ea' }}>
                    <View style={{ width: `${(amount / topTotal) * 100}%`, height: 6, borderRadius: 3, backgroundColor: '#5f9a5c' }} />
                  </View>
                </View>
              ))}
            </View>
          )}
          {reflection?.commitment?.trim() ? (
            <View style={{ padding: 14, borderRadius: 18, backgroundColor: '#f2f2f4' }}>
              <Text style={{ fontFamily: FONT.semibold, fontSize: 12, color: soft }}>Commitment for next month</Text>
              <Text style={{ fontFamily: FONT.regular, fontSize: 14, color: ink, marginTop: 4, lineHeight: 20 }}>{reflection.commitment.trim()}</Text>
            </View>
          ) : null}
          <Text style={{ fontFamily: FONT.regular, fontStyle: 'italic', fontSize: 12.5, color: soft, lineHeight: 18 }}>“{VERSES.faithful.text}” — {VERSES.faithful.ref}</Text>
        </View>
      </View>

      <View style={{ gap: 10, marginTop: 20 }}>
        {Platform.OS !== 'web' && <Button variant="gradient" title="Share as a picture" onPress={sharePicture} loading={busy} icon={<ImageIcon size={18} color={t.onPrimary} />} />}
        <Button variant={Platform.OS === 'web' ? 'gradient' : 'secondary'} title="Share as text" onPress={() => plan && shareText(buildReport(month, plan, owed, reflection), 'Stewardship report')} icon={<Share2 size={17} color={Platform.OS === 'web' ? t.onPrimary : t.text} />} />
        <Txt size={12} color={t.tertiary} style={{ textAlign: 'center' }}>Only you choose who sees this.</Txt>
      </View>
    </Screen>
  )
}
