import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { useBack } from '../../lib/backStack'
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer'

interface BottomSheetProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  /** Read aloud by screen readers; hidden from view because each sheet draws its own heading. */
  label?: string
}

/** The shadcn Drawer as a bottom sheet: drag it down, press Escape or tap outside to close. On wide screens it is a window in the middle (index.css). */
export function BottomSheet({ open, onClose, children, label = 'Details' }: BottomSheetProps) {
  useBack(open, onClose)
  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()} showSwipeHandle>
      <DrawerContent className="max-h-[88dvh] fp-sheet">
        <DrawerTitle className="sr-only">{label}</DrawerTitle>
        {/* A round close button, for anyone who does not know to drag the sheet down. */}
        <div className="flex justify-end px-4 -mb-3 relative z-10">
          <button type="button" onClick={onClose} aria-label="Close" className="fp-chip w-9 h-9 text-white transition-transform duration-[var(--duration-quick)] ease-smooth-out active:scale-95">
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-6 pt-0 pb-[max(32px,calc(env(safe-area-inset-bottom)+16px))]">{children}</div>
      </DrawerContent>
    </Drawer>
  )
}
