import { useState } from 'react'
import { Pressable, View, type PressableProps } from 'react-native'
import { Tabs, TabList, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { router, useGlobalSearchParams, usePathname } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChartColumn, ChevronRight, House, Landmark, Menu, PiggyBank, Plus, Settings, Target, Users, type LucideIcon } from 'lucide-react-native'
import { ActionCircle, Txt, useIsWide } from '@/components/ui'
import { Sheet } from '@/components/kit'
import { openSection, type Section } from '@/components/section'
import { useTheme } from '@/theme'

const openAdd = () => router.push('/add')

/** Width of the sidebar on wide screens (the same as the web app's). */
const SIDEBAR = 232

/** Money pages with their own place in the menu. They are also tabs inside Analytics. */
const MONEY: { section: Section; label: string; icon: LucideIcon }[] = [
  { section: 'budgets', label: 'Budgets', icon: Target },
  { section: 'savings', label: 'Savings', icon: PiggyBank },
  { section: 'loans', label: 'Loans', icon: Landmark },
]
/** Analytics in the menu opens its charts. */
const openCharts = () => openSection('overview')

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
 * Analytics and Menu (Budgets, Savings, Loans and Settings). Wide screens: the same places down a sidebar on the left.
 * The TabList and TabTriggers are written right here because Expo Router reads them from this JSX.
 */
export default function TabsLayout() {
  const t = useTheme()
  const wide = useIsWide()
  const insets = useSafeAreaInsets()
  const place = placeOf(usePathname())
  const params = useGlobalSearchParams<{ section?: string }>()
  const money = place === 'insights' ? MONEY.find((m) => m.section === params.section)?.section : undefined
  const [menu, setMenu] = useState(false)
  const pick = (go: () => void) => () => {
    setMenu(false)
    go()
  }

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
            <ActionCircle size={48} width={SIDEBAR - 32}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Plus size={20} color="#fff" strokeWidth={2} />
                <Txt weight="semibold" size={15} color="#fff">Add expense</Txt>
              </View>
            </ActionCircle>
          </Pressable>
          <TabTrigger name="index" href="/" asChild><SideItem icon={House} label="Home" on={place === 'home'} /></TabTrigger>
          {MONEY.map((m) => <SideButton key={m.section} icon={m.icon} label={m.label} on={money === m.section} onPress={() => openSection(m.section)} />)}
          <SideButton icon={ChartColumn} label="Analytics" on={place === 'insights' && !money} onPress={openCharts} />
          <TabTrigger name="insights" href="/insights" asChild><Hidden /></TabTrigger>
          <TabTrigger name="partner" href="/partner" asChild><SideItem icon={Users} label="Partner" on={place === 'partner'} /></TabTrigger>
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
    <>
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
          <ActionCircle size={46} width={62}>
            <Plus size={24} color="#fff" strokeWidth={2} />
          </ActionCircle>
        </Pressable>
        <BarButton icon={ChartColumn} label="Analytics" on={place === 'insights'} onPress={openCharts} />
        <BarButton icon={Menu} label="Menu" on={place === 'settings'} onPress={() => setMenu(true)} />
        <TabTrigger name="insights" href="/insights" asChild><Hidden /></TabTrigger>
        <TabTrigger name="settings" href="/settings" asChild><Hidden /></TabTrigger>
        <TabTrigger name="dashboard" href="/dashboard" asChild><Hidden /></TabTrigger>
      </TabList>
    </Tabs>
    <Sheet open={menu} onClose={() => setMenu(false)} title="Menu">
      <View style={{ backgroundColor: t.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 4, boxShadow: t.shadow }}>
        {MONEY.map((m) => <MenuRow key={m.section} icon={m.icon} label={m.label} onPress={pick(() => openSection(m.section))} />)}
      </View>
      <View style={{ backgroundColor: t.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 4, boxShadow: t.shadow }}>
        <MenuRow icon={Settings} label="Settings" onPress={pick(() => router.navigate('/settings'))} />
      </View>
    </Sheet>
    </>
  )
}

function MenuRow({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed ? 0.6 : 1 })}>
      <Icon size={20} color={t.text} strokeWidth={1.7} />
      <Txt weight="medium" size={16} style={{ flex: 1 }}>{label}</Txt>
      <ChevronRight size={18} color={t.secondary} strokeWidth={1.7} />
    </Pressable>
  )
}

interface ItemProps extends PressableProps { icon: LucideIcon; label: string; on: boolean }

/** The same look, for a page chosen by the tab router (Item) or opened by our own code (Button). */
function BarItem({ isFocused: _f, ref: _ref, ...props }: TabTriggerSlotProps & ItemProps) {
  void _ref
  void _f
  return <BarButton {...props} />
}

function BarButton({ icon: Icon, label, on, ...props }: ItemProps) {
  const t = useTheme()
  return (
    <Pressable {...props} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} style={{ flex: 1, minWidth: 0, height: 60, alignItems: 'center', justifyContent: 'center', gap: 5 }}>
      <View style={{ width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.accentSoft : 'transparent' }}>
        <Icon size={22} color={on ? t.accentInk : t.secondary} strokeWidth={1.75} />
      </View>
      <Txt weight={on ? 'semibold' : 'medium'} size={11} color={on ? t.accentInk : t.secondary}>{label}</Txt>
    </Pressable>
  )
}

function SideItem({ isFocused: _f, ref: _ref, ...props }: TabTriggerSlotProps & ItemProps) {
  void _ref
  void _f
  return <SideButton {...props} />
}

function SideButton({ icon: Icon, label, on, ...props }: ItemProps) {
  const t = useTheme()
  return (
    <Pressable {...props} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} style={({ hovered }) => ({ height: 44, borderRadius: 16, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: on ? t.accentSoft : hovered ? t.card : 'transparent' })}>
      <Icon size={20} color={on ? t.accentInk : t.secondary} strokeWidth={1.75} />
      <Txt weight={on ? 'semibold' : 'medium'} size={15} color={on ? t.accentInk : t.secondary}>{label}</Txt>
    </Pressable>
  )
}

/** Takes a trigger's place without showing anything. */
function Hidden({ isFocused: _f, ref: _r }: TabTriggerSlotProps) {
  void _f
  void _r
  return <View style={{ display: 'none' }} />
}
