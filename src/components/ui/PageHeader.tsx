import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useBack } from '../../lib/backStack'

/**
 * The header for full-screen pages: a round back button, the title centred in a 17px semibold, and an
 * optional round button on the right. The two sides are the same width so the title stays centred.
 */
export function PageHeader({ title, onBack, right, className, hidden = false, tab = false }: { /** One of the menu's own pages: computers have the sidebar, so no back button there. */ tab?: boolean;  title: ReactNode; onBack?: () => void; right?: ReactNode; className?: string; /** The page is kept ready but not on screen, so the phone's Back is not for it. */ hidden?: boolean }) {
  useBack(!!onBack && !hidden, () => onBack?.())
  return (
    <div className={cn('grid grid-cols-[44px_minmax(0,1fr)_44px] lg:grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 lg:gap-4 h-12 mb-7', className)}>
      {onBack ? (
        <button type="button" onClick={onBack} aria-label="Back" className={cn('w-11 h-11 rounded-full bg-card flex items-center justify-center text-white transition-transform duration-[var(--duration-quick)] ease-smooth-out active:scale-95', tab && 'lg:hidden')}>
          <ArrowLeft size={20} strokeWidth={1.8} />
        </button>
      ) : (
        <span />
      )}
      <h1 className={cn('text-center lg:text-left text-white text-[17px] lg:text-[24px] lg:leading-tight font-semibold truncate', tab && 'lg:col-span-2')}>{title}</h1>
      <div className="flex justify-end">{right}</div>
    </div>
  )
}

/** A round white icon button for the right side of a PageHeader. */
export function HeaderIconButton({ label, onClick, children }: { label: string; onClick?: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="w-11 h-11 rounded-full bg-card flex items-center justify-center text-white transition-transform duration-[var(--duration-quick)] ease-smooth-out active:scale-95">
      {children}
    </button>
  )
}

/** A "back to …" link inside a page: a small round chip with the place it goes back to. */
export function BackLink({ label, onClick }: { label: string; onClick: () => void }) {
  useBack(true, onClick)
  return (
    <button type="button" onClick={onClick} className="group -ml-1 mb-4 inline-flex h-11 items-center gap-2.5 pr-3 text-secondary text-[15px] font-medium">
      <span className="w-9 h-9 rounded-full bg-card flex items-center justify-center text-white transition-transform duration-[var(--duration-quick)] ease-smooth-out group-active:scale-95">
        <ArrowLeft size={17} strokeWidth={1.8} />
      </span>
      {label}
    </button>
  )
}
