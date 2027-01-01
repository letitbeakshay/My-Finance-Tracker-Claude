import { useEffect, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { Activity, BarChart3, Clock, KanbanSquare, Link2, LogOut, MessageSquare, Ticket, Users, type LucideIcon } from 'lucide-react'
import { Gate, leave } from './Gate'
import { ActivityPage, CodesPage, FeedbackPage, LinksPage, OverviewPage, UsersPage, WaitlistPage } from './pages'

const PAGES: { id: string; label: string; icon: LucideIcon; page: () => ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: BarChart3, page: () => <OverviewPage /> },
  { id: 'users', label: 'Users', icon: Users, page: () => <UsersPage /> },
  { id: 'feedback', label: 'Feedback', icon: MessageSquare, page: () => <FeedbackPage /> },
  { id: 'codes', label: 'Invite codes', icon: Ticket, page: () => <CodesPage /> },
  { id: 'links', label: 'Affiliate links', icon: Link2, page: () => <LinksPage /> },
  { id: 'waitlist', label: 'Wait list', icon: Clock, page: () => <WaitlistPage /> },
  { id: 'activity', label: 'Activity', icon: Activity, page: () => <ActivityPage /> },
]

const pageFromUrl = () => {
  const id = location.hash.slice(1)
  // Users used to be called People: old links still open it.
  return PAGES.find((p) => p.id === (id === 'people' ? 'users' : id)) ?? PAGES[0]
}

export const AdminApp = () => <Gate title="Admin sign in">{(me) => <Panel email={me.email} />}</Gate>

function Panel({ email }: { email: string }) {
  const [page, setPage] = useState(pageFromUrl)
  // On a phone the tabs scroll sideways: keep the chosen one in view.
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    const tab = nav.current?.querySelector<HTMLElement>('[aria-current]')
    if (tab && nav.current) nav.current.scrollTo({ left: tab.offsetLeft - (nav.current.clientWidth - tab.offsetWidth) / 2 })
  }, [page])
  useEffect(() => {
    const onHash = () => {
      setPage(pageFromUrl())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <div className="min-h-dvh fp-page md:grid md:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="md:sticky md:top-0 md:h-dvh md:flex md:flex-col md:py-7 md:px-4 md:border-r border-border max-md:sticky max-md:top-0 max-md:z-20 bg-bg pt-[env(safe-area-inset-top)]">
        <div className="flex items-center justify-between px-5 md:px-3 pt-4 md:pt-0 pb-2 md:pb-6">
          <p className="text-white text-[17px] font-semibold leading-tight">Faithful Portion<span className="block text-secondary text-[13px] font-medium">Admin</span></p>
          <button type="button" onClick={() => leave()} aria-label="Sign out" className="md:hidden w-11 h-11 rounded-full bg-card flex items-center justify-center text-white"><LogOut size={18} /></button>
        </div>
        <nav ref={nav} aria-label="Admin pages" className="relative flex md:flex-col gap-1.5 overflow-x-auto [scrollbar-width:none] px-5 md:px-0 py-2 md:py-0">
          {PAGES.map((p) => {
            const on = p.id === page.id
            return (
              <a
                key={p.id}
                href={`#${p.id}`}
                aria-current={on ? 'page' : undefined}
                className={clsx(
                  'h-11 px-4 rounded-full flex items-center gap-2.5 text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-[var(--duration-quick)]',
                  on ? 'bg-primary text-onfill' : 'bg-card md:bg-transparent text-white md:hover:bg-surface',
                )}
              >
                <p.icon size={18} strokeWidth={1.8} /> {p.label}
              </a>
            )
          })}
          <a href="/prod-progress/" className="h-11 px-4 rounded-full flex items-center gap-2.5 text-[14px] font-semibold whitespace-nowrap shrink-0 bg-card md:bg-transparent text-white md:hover:bg-surface transition-colors duration-[var(--duration-quick)]">
            <KanbanSquare size={18} strokeWidth={1.8} /> Product board
          </a>
        </nav>
        <div className="hidden md:block mt-auto px-3">
          <p className="text-secondary text-[13px] truncate" title={email}>{email}</p>
          <button type="button" onClick={() => leave()} className="text-white text-[14px] font-semibold h-11 inline-flex items-center gap-2"><LogOut size={16} /> Sign out</button>
        </div>
      </aside>
      <main className="px-5 md:px-10 pt-4 md:pt-8 pb-16 w-full max-w-[1080px] min-w-0">{page.page()}</main>
    </div>
  )
}
