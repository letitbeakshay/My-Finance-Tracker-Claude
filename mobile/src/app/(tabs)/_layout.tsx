import { Pressable, StyleSheet, View } from 'react-native'
import { Tabs, TabList, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { router, usePathname } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BlurView } from 'expo-blur'
import { ChartColumn, House, LayoutDashboard, Plus, Receipt, Settings, type LucideIcon } from 'lucide-react-native'
import { ColumnProvider, COLUMN, GradientCircle, Txt, useIsWide } from '@/components/ui'
import { ThemeToggle } from '@/components/section'
import { useTheme } from '@/theme'

const openAdd = () => router.push('/add')

/**
 * One set of tabs: a floating pill bar with a big + on phones, a sidebar on wide screens.
 * The TabList and TabTriggers are written right here because Expo Router reads them from this JSX.
 */
export default function TabsLayout() {
  const t = useTheme()
  const wide = useIsWide()
  const insets = useSafeAreaInsets()
  const dark = t.scheme === 'dark'
  const path = usePathname()

  if (wide) {
    const onDashboard = path.startsWith('/dashboard')
    const showBar = path === '/' || path === '/insights'
    return (
      <Tabs style={{ flex: 1, backgroundColor: t.bg }}>
        {/* Top bar as on the web app's desktop: the Expense | Dashboard switch in the middle, the theme button on the right. */}
        <TabList style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingTop: insets.top + 10, paddingBottom: 10 }}>
          <View style={{ width: 74 }} />
          <View style={{ width: 380, height: 48, borderRadius: 24, padding: 4, flexDirection: 'row', backgroundColor: dark ? 'rgba(255,255,255,0.07)' : 'rgba(20,20,30,0.06)', borderWidth: 1, borderColor: t.border }}>
            <SwitchButton label="Expense" on={!onDashboard} onPress={() => router.navigate('/')} />
            <SwitchButton label="Dashboard" on={onDashboard} onPress={() => router.navigate('/dashboard')} />
          </View>
          <View style={{ width: 74, alignItems: 'flex-end' }}><ThemeToggle /></View>
          {/* Expo Router only registers pages through triggers placed directly in the TabList; these are invisible. */}
          <TabTrigger name="index" href="/" asChild><Hidden /></TabTrigger>
          <TabTrigger name="insights" href="/insights" asChild><Hidden /></TabTrigger>
          <TabTrigger name="dashboard" href="/dashboard" asChild><Hidden /></TabTrigger>
          <TabTrigger name="settings" href="/settings" asChild><Hidden /></TabTrigger>
        </TabList>
        <ColumnProvider on={!onDashboard}>
          <TabSlot style={{ flex: 1 }} />
        </ColumnProvider>
        {showBar && <ColumnBar insights={path === '/insights'} />}
      </Tabs>
    )
  }

  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList style={{ position: 'absolute', left: 16, right: 16, bottom: Math.max(insets.bottom, 12), height: 68, borderRadius: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 8, boxShadow: '0px 12px 32px -14px rgba(20,20,30,0.35)', borderWidth: 1, borderColor: t.cardEdge, backgroundColor: dark ? 'rgba(24,24,28,0.92)' : 'rgba(255,255,255,0.9)' }}>
        <BlurView intensity={40} tint={dark ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, { borderRadius: 34, overflow: 'hidden' }]} />
        <TabTrigger name="index" href="/" asChild><BarButton icon={Receipt} label="Expense" /></TabTrigger>
        <TabTrigger name="insights" href="/insights" asChild><BarButton icon={ChartColumn} label="Insights" /></TabTrigger>
        <Pressable onPress={openAdd} accessibilityRole="button" accessibilityLabel="Add expense" style={({ pressed }) => [{ marginTop: -30 }, pressed && { transform: [{ scale: 0.95 }] }]}>
          <GradientCircle size={60}>
            <Plus size={28} color={t.onPrimary} strokeWidth={2} />
          </GradientCircle>
        </Pressable>
        <TabTrigger name="dashboard" href="/dashboard" asChild><BarButton icon={LayoutDashboard} label="Dashboard" /></TabTrigger>
        <TabTrigger name="settings" href="/settings" asChild><BarButton icon={Settings} label="Settings" /></TabTrigger>
      </TabList>
    </Tabs>
  )
}

function BarButton({ icon: Icon, label, isFocused, ref: _ref, ...props }: TabTriggerSlotProps & { icon: LucideIcon; label: string }) {
  void _ref
  const t = useTheme()
  return (
    <Pressable {...props} accessibilityLabel={label} style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: isFocused ? t.primary : 'transparent' }}>
        <Icon size={21} color={isFocused ? t.onPrimary : t.secondary} strokeWidth={1.7} />
      </View>
    </Pressable>
  )
}

function SwitchButton({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.primary : 'transparent' }}>
      <Txt weight={on ? 'semibold' : 'medium'} size={15} color={on ? t.onPrimary : t.secondary}>{label}</Txt>
    </Pressable>
  )
}

/** Takes a trigger's place without showing anything. */
function Hidden({ isFocused: _f, ref: _r }: TabTriggerSlotProps) {
  void _f
  void _r
  return <View style={{ display: 'none' }} />
}

/** The web app's desktop bar under the Expense column: Home, a big +, Insights. */
function ColumnBar({ insights }: { insights: boolean }) {
  const t = useTheme()
  const item = (label: string, Icon: LucideIcon, on: boolean, href: '/' | '/insights') => (
    <Pressable onPress={() => router.navigate(href)} accessibilityRole="link" accessibilityLabel={label} style={{ width: 64, alignItems: 'center', gap: 4 }}>
      <Icon size={24} color={on ? t.accentInk : t.tertiary} strokeWidth={2} />
      <Txt weight="medium" size={11} color={on ? t.accentInk : t.tertiary}>{label}</Txt>
    </Pressable>
  )
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: COLUMN, paddingHorizontal: 24, paddingBottom: 24, paddingTop: 8 }}>
        <View style={{ height: 76, borderRadius: 28, paddingHorizontal: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: t.border, backgroundColor: t.scheme === 'dark' ? 'rgba(24,24,28,0.95)' : 'rgba(255,255,255,0.95)', boxShadow: '0px 8px 24px rgba(60,58,59,0.12)' }}>
          {item('Home', House, !insights, '/')}
          <Pressable onPress={openAdd} accessibilityRole="button" accessibilityLabel="Add expense" style={({ pressed }) => [{ width: 64, height: 64, borderRadius: 32, marginTop: -32, alignItems: 'center', justifyContent: 'center', backgroundColor: t.primary, boxShadow: '0px 6px 16px rgba(60,58,59,0.25)' }, pressed && { transform: [{ scale: 0.9 }] }]}>
            <Plus size={28} color={t.onPrimary} strokeWidth={2.75} />
          </Pressable>
          {item('Insights', ChartColumn, insights, '/insights')}
        </View>
      </View>
    </View>
  )
}
