import { useState } from 'react'
import { motion } from 'framer-motion'
import clsx from 'clsx'
import { ChartColumn, House, Landmark, Menu, MessageSquareHeart, PiggyBank, Plus, Settings, Target, Users, type LucideIcon } from 'lucide-react'
import { BottomSheet } from '../ui/BottomSheet'
import { RowCard, SettingsRow } from '../settings/AccountCard'

export type Tab = 'home' | 'partner' | 'insights' | 'settings'
/** Money pages with their own place in the menu. They are also tabs inside Analytics. */
export type MenuSection = 'budgets' | 'savings' | 'loans'

interface AppNavProps {
  active: Tab | null
  /** Set while one of the money pages is open. */
  section: MenuSection | null
  onChange: (tab: Tab) => void
  onSection: (section: MenuSection) => void
  onAdd: () => void
  /** Sidebar only; on phones it is on Home and in Settings. */
  onFeedback: () => void
  /** The bar along the bottom on phones. Full-screen pages hide it; the sidebar on computers always stays. */
  bar: boolean
  /** The add page is already open, so the sidebar's button only marks it (pressing it would clear what was typed). */
  adding: boolean
}

const TABS: Record<Tab, { label: string; icon: LucideIcon }> = {
  home: { label: 'Home', icon: House },
  partner: { label: 'Partner', icon: Users },
  insights: { label: 'Analytics', icon: ChartColumn },
  settings: { label: 'Settings', icon: Settings },
}
const SECTIONS: { section: MenuSection; label: string; icon: LucideIcon }[] = [
  { section: 'budgets', label: 'Budgets', icon: Target },
  { section: 'savings', label: 'Savings', icon: PiggyBank },
  { section: 'loans', label: 'Loans', icon: Landmark },
]

function SideItem({ label, icon: Icon, on, onClick, className }: { label: string; icon: LucideIcon; on?: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      className={clsx(
        'h-11 shrink-0 px-3 rounded-2xl flex items-center gap-3 text-[15px] transition-colors duration-[var(--duration-quick)]',
        on ? 'bg-accent-soft text-accent-ink font-semibold' : 'text-secondary font-medium hover:bg-card',
        className,
      )}
    >
      <Icon size={20} strokeWidth={1.75} />
      {label}
    </button>
  )
}

function BarItem({ label, icon: Icon, on, onClick }: { label: string; icon: LucideIcon; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      className={clsx(
        'flex-1 min-w-0 h-[60px] flex flex-col items-center justify-center gap-[5px] text-[11px] leading-tight',
        on ? 'text-accent-ink font-semibold' : 'text-secondary font-medium',
      )}
    >
      <span className={clsx('w-14 h-8 rounded-2xl flex items-center justify-center transition-colors duration-[var(--duration-quick)]', on && 'bg-accent-soft')}>
        <Icon size={22} strokeWidth={1.75} />
      </span>
      <span>{label}</span>
    </button>
  )
}

/**
 * The main menu. Phones: a white bar along the bottom with Home, Partner, a green +, Analytics and Menu, which opens
 * Budgets, Savings, Loans and Settings.
 * Wide screens: the same places down a sidebar on the left, with the add button at the top.
 */
export function AppNav({ active, section, onChange, onSection, onAdd, onFeedback, bar, adding }: AppNavProps) {
  const [menu, setMenu] = useState(false)
  const tab = (t: Tab) => <BarItem label={TABS[t].label} icon={TABS[t].icon} on={active === t} onClick={() => onChange(t)} />
  const side = (t: Tab) => <SideItem label={TABS[t].label} icon={TABS[t].icon} on={active === t && !section} onClick={() => onChange(t)} />
  const pick = (go: () => void) => () => {
    setMenu(false)
    go()
  }
  return (
    <>
      {bar && <nav
        aria-label="Main"
        className="fp-tabbar md:hidden fixed bottom-0 inset-x-0 z-30 bg-card flex items-center justify-between px-3 pt-2.5 pb-[max(20px,calc(env(safe-area-inset-bottom)+10px))]"
        style={{ boxShadow: '0 -1px 0 var(--color-border)' }}
      >
        {tab('home')}
        {tab('partner')}
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onAdd}
          aria-label="Add expense"
          className="fp-action shrink-0 w-[62px] h-[46px] rounded-[23px] flex items-center justify-center"
        >
          <Plus size={24} strokeWidth={2} />
        </motion.button>
        {tab('insights')}
        <BarItem label="Menu" icon={Menu} on={active === 'settings'} onClick={() => setMenu(true)} />
      </nav>}

      <BottomSheet open={menu} onClose={() => setMenu(false)} label="Menu">
        <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em] mb-4">Menu</h2>
        <div className="flex flex-col gap-3">
          <RowCard>
            {SECTIONS.map((s) => <SettingsRow key={s.section} icon={s.icon} label={s.label} onClick={pick(() => onSection(s.section))} />)}
          </RowCard>
          <RowCard>
            <SettingsRow icon={Settings} label="Settings" onClick={pick(() => onChange('settings'))} />
          </RowCard>
        </div>
      </BottomSheet>

      <nav
        aria-label="Main"
        className="hidden md:flex fixed left-0 top-0 bottom-0 z-30 w-[232px] flex-col gap-1 px-4 overflow-y-auto border-r border-border pt-[max(24px,calc(env(safe-area-inset-top)+24px))] pb-[max(24px,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center gap-2.5 px-3 mb-6">
          <span className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center text-[15px] font-semibold">F</span>
          <span className="text-white text-[16px] font-semibold tracking-tight">Faithful Portion</span>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onAdd}
          disabled={adding}
          aria-current={adding ? 'page' : undefined}
          className={clsx('h-12 rounded-full flex items-center justify-center gap-2 text-[15px] font-semibold mb-4', adding ? 'bg-accent-soft text-accent-ink' : 'fp-action')}
        >
          <Plus size={20} strokeWidth={2} /> Add expense
        </motion.button>
        {side('home')}
        {SECTIONS.map((s) => <SideItem key={s.section} label={s.label} icon={s.icon} on={section === s.section} onClick={() => onSection(s.section)} />)}
        {side('insights')}
        {side('partner')}
        {side('settings')}
        <SideItem label="Feedback" icon={MessageSquareHeart} onClick={onFeedback} className="mt-auto" />
      </nav>
    </>
  )
}
