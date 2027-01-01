import { motion } from 'framer-motion'
import clsx from 'clsx'
import { ChartColumn, House, MessageSquareHeart, Plus, Settings, Users, type LucideIcon } from 'lucide-react'

export type Tab = 'home' | 'partner' | 'insights' | 'settings'

interface AppNavProps {
  active: Tab | null
  onChange: (tab: Tab) => void
  onAdd: () => void
  /** Sidebar only; on phones it is on Home and in Settings. */
  onFeedback: () => void
  /** The bar along the bottom on phones. Full-screen pages hide it; the sidebar on computers always stays. */
  bar: boolean
  /** The add page is already open, so the sidebar's button only marks it (pressing it would clear what was typed). */
  adding: boolean
}

const ITEMS: { tab: Tab; label: string; icon: LucideIcon }[] = [
  { tab: 'home', label: 'Home', icon: House },
  { tab: 'partner', label: 'Partner', icon: Users },
  { tab: 'insights', label: 'Analytics', icon: ChartColumn },
  { tab: 'settings', label: 'Settings', icon: Settings },
]

function BarItem({ label, icon: Icon, on, onClick }: { label: string; icon: LucideIcon; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      className={clsx(
        'flex-1 min-w-0 h-[60px] flex flex-col items-center justify-center gap-[5px] text-[11px] leading-tight',
        on ? 'text-primary font-semibold' : 'text-secondary font-medium',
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
 * The main menu. Phones: a white bar along the bottom with Home, Partner, a green +, Analytics and Settings.
 * Wide screens: the same places down a sidebar on the left, with the add button at the top.
 */
export function AppNav({ active, onChange, onAdd, onFeedback, bar, adding }: AppNavProps) {
  const [first, second, ...rest] = ITEMS
  return (
    <>
      {bar && <nav
        aria-label="Main"
        className="fp-tabbar md:hidden fixed bottom-0 inset-x-0 z-30 bg-card flex items-center justify-between px-3 pt-2.5 pb-[max(20px,calc(env(safe-area-inset-bottom)+10px))]"
        style={{ boxShadow: '0 -1px 0 var(--color-border)' }}
      >
        {[first, second].map((it) => (
          <BarItem key={it.tab} label={it.label} icon={it.icon} on={active === it.tab} onClick={() => onChange(it.tab)} />
        ))}
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onAdd}
          aria-label="Add expense"
          className="fp-action shrink-0 w-[62px] h-[46px] rounded-[23px] flex items-center justify-center"
        >
          <Plus size={24} strokeWidth={2} />
        </motion.button>
        {rest.map((it) => (
          <BarItem key={it.tab} label={it.label} icon={it.icon} on={active === it.tab} onClick={() => onChange(it.tab)} />
        ))}
      </nav>}

      <nav
        aria-label="Main"
        className="hidden md:flex fixed left-0 top-0 bottom-0 z-30 w-[232px] flex-col gap-1 px-4 border-r border-border pt-[max(24px,calc(env(safe-area-inset-top)+24px))] pb-[max(24px,env(safe-area-inset-bottom))]"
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
          className={clsx('h-12 rounded-full flex items-center justify-center gap-2 text-[15px] font-semibold mb-4', adding ? 'bg-accent-soft text-primary' : 'fp-action')}
        >
          <Plus size={20} strokeWidth={2} /> Add expense
        </motion.button>
        {ITEMS.map((it) => {
          const on = active === it.tab
          const Icon = it.icon
          return (
            <button
              key={it.tab}
              type="button"
              onClick={() => onChange(it.tab)}
              aria-current={on ? 'page' : undefined}
              className={clsx(
                'h-11 px-3 rounded-2xl flex items-center gap-3 text-[15px] transition-colors duration-[var(--duration-quick)]',
                on ? 'bg-accent-soft text-primary font-semibold' : 'text-secondary font-medium hover:bg-card',
              )}
            >
              <Icon size={20} strokeWidth={1.75} />
              {it.label}
            </button>
          )
        })}
        <button
          type="button"
          onClick={onFeedback}
          className="mt-auto h-11 px-3 rounded-2xl flex items-center gap-3 text-[15px] text-secondary font-medium hover:bg-card transition-colors duration-[var(--duration-quick)]"
        >
          <MessageSquareHeart size={20} strokeWidth={1.75} />
          Feedback
        </button>
      </nav>
    </>
  )
}
