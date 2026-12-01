import { LinearGradient } from 'expo-linear-gradient'
import { Image, Pressable, StyleSheet, View } from 'react-native'
import { Tabs, TabList, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BlurView } from 'expo-blur'
import { ChartColumn, LayoutDashboard, Plus, Receipt, Settings, type LucideIcon } from 'lucide-react-native'
import { APP_NAME } from '@shared/lib/config'
import { GradientCircle, Txt, useIsWide } from '@/components/ui'
import { GREEN_GRADIENT, useTheme } from '@/theme'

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

  if (wide) {
    return (
      <Tabs style={{ flex: 1, flexDirection: 'row' }}>
        {/* The TabList is the sidebar itself: Expo Router only finds triggers directly inside a TabList. */}
        <TabList style={{ width: 248, flexDirection: 'column', justifyContent: 'flex-start', gap: 6, paddingHorizontal: 18, paddingTop: insets.top + 28, paddingBottom: 28, borderRightWidth: 1, borderColor: t.border, backgroundColor: dark ? 'rgba(23,30,24,0.6)' : 'rgba(255,255,255,0.55)' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 26, paddingHorizontal: 6 }}>
            <Image source={require('@/assets/images/icon.png')} style={{ width: 34, height: 34, borderRadius: 10 }} />
            <Txt weight="semibold" size={16}>{APP_NAME}</Txt>
          </View>
          <Pressable onPress={openAdd} accessibilityRole="button" style={({ pressed }) => [{ height: 48, borderRadius: 24, overflow: 'hidden', marginBottom: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, pressed && { opacity: 0.9 }]}>
            <LinearGradient colors={GREEN_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 1 }}>
              <Plus size={19} color="#ffffff" />
              <Txt weight="semibold" size={15} color="#ffffff">Add expense</Txt>
            </View>
          </Pressable>
          <TabTrigger name="index" href="/" asChild><SideButton icon={Receipt} label="Expense" /></TabTrigger>
          <TabTrigger name="insights" href="/insights" asChild><SideButton icon={ChartColumn} label="Insights" /></TabTrigger>
          <TabTrigger name="dashboard" href="/dashboard" asChild><SideButton icon={LayoutDashboard} label="Dashboard" /></TabTrigger>
          <TabTrigger name="settings" href="/settings" asChild><SideButton icon={Settings} label="Settings" /></TabTrigger>
        </TabList>
        <TabSlot style={{ flex: 1 }} />
      </Tabs>
    )
  }

  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList style={{ position: 'absolute', left: 16, right: 16, bottom: Math.max(insets.bottom, 12), height: 68, borderRadius: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 8, boxShadow: '0px 12px 32px -14px rgba(20,40,25,0.35)', borderWidth: 1, borderColor: t.cardEdge, backgroundColor: dark ? 'rgba(23,30,24,0.92)' : 'rgba(255,255,255,0.9)' }}>
        <BlurView intensity={40} tint={dark ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, { borderRadius: 34, overflow: 'hidden' }]} />
        <TabTrigger name="index" href="/" asChild><BarButton icon={Receipt} label="Expense" /></TabTrigger>
        <TabTrigger name="insights" href="/insights" asChild><BarButton icon={ChartColumn} label="Insights" /></TabTrigger>
        <Pressable onPress={openAdd} accessibilityRole="button" accessibilityLabel="Add expense" style={({ pressed }) => [{ marginTop: -30 }, pressed && { transform: [{ scale: 0.95 }] }]}>
          <GradientCircle size={60}>
            <Plus size={28} color="#ffffff" strokeWidth={2} />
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

function SideButton({ icon: Icon, label, isFocused, ref: _ref, ...props }: TabTriggerSlotProps & { icon: LucideIcon; label: string }) {
  void _ref
  const t = useTheme()
  return (
    <Pressable {...props} accessibilityLabel={label} style={{ alignSelf: 'stretch' }}>
      <View style={{ height: 46, borderRadius: 23, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: isFocused ? t.primary : 'transparent' }}>
        <Icon size={19} color={isFocused ? t.onPrimary : t.secondary} strokeWidth={1.7} />
        <Txt weight={isFocused ? 'semibold' : 'medium'} size={15} color={isFocused ? t.onPrimary : t.secondary}>{label}</Txt>
      </View>
    </Pressable>
  )
}
