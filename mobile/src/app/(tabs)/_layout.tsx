import { Pressable, View } from 'react-native'
import { Tabs, TabList, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { router, usePathname } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChartColumn, House, Plus, Settings, Users, type LucideIcon } from 'lucide-react-native'
import { GradientCircle, Txt, useIsWide } from '@/components/ui'
import { useTheme } from '@/theme'

const openAdd = () => router.push('/add')

/** Width of the sidebar on wide screens (the same as the web app's). */
const SIDEBAR = 232

type Place = 'home' | 'partner' | 'insights' | 'settings'

/** Which menu item is lit: the money pages opened from Home's tiles count as Home. */
function placeOf(path: string): Place {
  if (path.startsWith('/partner')) return 'partner'
  if (path.startsWith('/insights')) return 'insights'
  if (path.startsWith('/settings')) return 'settings'
  return 'home'
}

/**
 * The main menu, as on the web app. Phones: a white bar along the bottom with Home, Partner, a green +,
 * Analytics and Settings. Wide screens: the same places down a sidebar on the left.
 * The TabList and TabTriggers are written right here because Expo Router reads them from this JSX.
 */
export default function TabsLayout() {
  const t = useTheme()
  const wide = useIsWide()
  const insets = useSafeAreaInsets()
  const place = placeOf(usePathname())

  if (wide) {
    return (
      <Tabs style={{ flex: 1, backgroundColor: t.bg, flexDirection: 'row' }}>
        <TabList style={{ width: SIDEBAR, flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', gap: 4, paddingHorizontal: 16, paddingTop: insets.top + 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, marginBottom: 24 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Txt weight="semibold" size={15} color={t.onPrimary}>F</Txt>
            </View>
            <Txt weight="semibold" size={16}>Faithful Portion</Txt>
          </View>
          <Pressable onPress={openAdd} accessibilityRole="button" style={({ pressed }) => [{ marginBottom: 16 }, pressed && { transform: [{ scale: 0.97 }] }]}>
            <GradientCircle size={48} width={SIDEBAR - 32}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Plus size={20} color="#fff" strokeWidth={2} />
                <Txt weight="semibold" size={15} color="#fff">Add expense</Txt>
              </View>
            </GradientCircle>
          </Pressable>
          <TabTrigger name="index" href="/" asChild><SideItem icon={House} label="Home" on={place === 'home'} /></TabTrigger>
          <TabTrigger name="partner" href="/partner" asChild><SideItem icon={Users} label="Partner" on={place === 'partner'} /></TabTrigger>
          <TabTrigger name="insights" href="/insights" asChild><SideItem icon={ChartColumn} label="Analytics" on={place === 'insights'} /></TabTrigger>
          <TabTrigger name="settings" href="/settings" asChild><SideItem icon={Settings} label="Settings" on={place === 'settings'} /></TabTrigger>
          {/* Expo Router only registers pages through triggers placed directly in the TabList; this one is invisible. */}
          <TabTrigger name="dashboard" href="/dashboard" asChild><Hidden /></TabTrigger>
        </TabList>
        <View style={{ flex: 1 }}>
          <TabSlot style={{ flex: 1 }} />
        </View>
      </Tabs>
    )
  }

  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 12,
          paddingTop: 10,
          paddingBottom: Math.max(insets.bottom, 10) + 10,
          backgroundColor: t.card,
          boxShadow: `0px -1px 0px ${t.border}`,
        }}
      >
        <TabTrigger name="index" href="/" asChild><BarItem icon={House} label="Home" on={place === 'home'} /></TabTrigger>
        <TabTrigger name="partner" href="/partner" asChild><BarItem icon={Users} label="Partner" on={place === 'partner'} /></TabTrigger>
        <Pressable onPress={openAdd} accessibilityRole="button" accessibilityLabel="Add expense" style={({ pressed }) => [pressed && { transform: [{ scale: 0.94 }] }]}>
          <GradientCircle size={46} width={62}>
            <Plus size={24} color="#fff" strokeWidth={2} />
          </GradientCircle>
        </Pressable>
        <TabTrigger name="insights" href="/insights" asChild><BarItem icon={ChartColumn} label="Analytics" on={place === 'insights'} /></TabTrigger>
        <TabTrigger name="settings" href="/settings" asChild><BarItem icon={Settings} label="Settings" on={place === 'settings'} /></TabTrigger>
        <TabTrigger name="dashboard" href="/dashboard" asChild><Hidden /></TabTrigger>
      </TabList>
    </Tabs>
  )
}

function BarItem({ icon: Icon, label, on, isFocused: _f, ref: _ref, ...props }: TabTriggerSlotProps & { icon: LucideIcon; label: string; on: boolean }) {
  void _ref
  void _f
  const t = useTheme()
  return (
    <Pressable {...props} accessibilityLabel={label} accessibilityState={{ selected: on }} style={{ flex: 1, minWidth: 0, height: 60, alignItems: 'center', justifyContent: 'center', gap: 5 }}>
      <View style={{ width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.accentSoft : 'transparent' }}>
        <Icon size={22} color={on ? t.primary : t.secondary} strokeWidth={1.75} />
      </View>
      <Txt weight={on ? 'semibold' : 'medium'} size={11} color={on ? t.primary : t.secondary}>{label}</Txt>
    </Pressable>
  )
}

function SideItem({ icon: Icon, label, on, isFocused: _f, ref: _ref, ...props }: TabTriggerSlotProps & { icon: LucideIcon; label: string; on: boolean }) {
  void _ref
  void _f
  const t = useTheme()
  return (
    <Pressable {...props} accessibilityLabel={label} accessibilityState={{ selected: on }} style={({ hovered }) => ({ height: 44, borderRadius: 16, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: on ? t.accentSoft : hovered ? t.card : 'transparent' })}>
      <Icon size={20} color={on ? t.primary : t.secondary} strokeWidth={1.75} />
      <Txt weight={on ? 'semibold' : 'medium'} size={15} color={on ? t.primary : t.secondary}>{label}</Txt>
    </Pressable>
  )
}

/** Takes a trigger's place without showing anything. */
function Hidden({ isFocused: _f, ref: _r }: TabTriggerSlotProps) {
  void _f
  void _r
  return <View style={{ display: 'none' }} />
}
