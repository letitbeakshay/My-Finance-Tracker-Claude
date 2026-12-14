import { Pressable, View } from 'react-native'
import { router, type Href } from 'expo-router'
import { FileText, FileUp, HandHeart, Landmark, List, PiggyBank, Target, type LucideIcon } from 'lucide-react-native'
import { Card, SectionTitle, Txt, useIsWide } from '@/components/ui'
import { useTheme } from '@/theme'

export const PLACES: { href: Href; label: string; hint: string; icon: LucideIcon }[] = [
  { href: '/transactions', label: 'Transactions', hint: 'Every entry, by day', icon: List },
  { href: '/budgets', label: 'Budgets', hint: 'Monthly plan and limits', icon: Target },
  { href: '/stewardship', label: 'Stewardship', hint: 'Give, save, live', icon: HandHeart },
  { href: '/savings', label: 'Savings', hint: 'FDs, SIPs, funds', icon: PiggyBank },
  { href: '/loans', label: 'Loans', hint: 'EMIs and money lent', icon: Landmark },
  { href: '/report', label: 'Monthly report', hint: 'Share the month', icon: FileText },
  { href: '/import', label: 'Import statement', hint: 'From a bank PDF', icon: FileUp },
]

/** Tiles that open every part of the app that is not a tab. */
export function ManageGrid() {
  const t = useTheme()
  const wide = useIsWide()
  return (
    <Card>
      <SectionTitle>Manage</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {PLACES.map(({ href, label, hint, icon: Icon }) => (
          <Pressable
            key={label}
            onPress={() => router.push(href)}
            accessibilityRole="link"
            accessibilityLabel={label}
            style={({ pressed }) => ({ flexBasis: wide ? '22%' : '45%', flexGrow: 1, padding: 14, gap: 10, borderRadius: 22, borderWidth: 1, borderColor: t.border, backgroundColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.7)', opacity: pressed ? 0.8 : 1 })}
          >
            <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accentSoft }}>
              <Icon size={18} color={t.accentInk} strokeWidth={1.8} />
            </View>
            <View>
              <Txt weight="semibold" size={14.5}>{label}</Txt>
              <Txt size={12} color={t.tertiary}>{hint}</Txt>
            </View>
          </Pressable>
        ))}
      </View>
    </Card>
  )
}
