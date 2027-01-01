import clsx from 'clsx'
import { Check, HeartHandshake, Mail, MessageSquare, Send, Users, X } from 'lucide-react'
import { BottomSheet } from '../ui/BottomSheet'
import { noticeText, noticeTime, type Notice } from '../../lib/notices'

const ICON = { sent: Send, invited: Mail, accepted: Check, you_accepted: Check, declined: X, shared_back: HeartHandshake, stopped: Users, news: MessageSquare } as const

/** The bell on Home: invites, sharing news and answers to feedback. A waiting invite can be answered from here. */
export function NoticesSheet({ open, notices, onClose, onAnswer, onPartner }: { open: boolean; notices: Notice[]; onClose: () => void; onAnswer: (token: string) => void; onPartner: () => void }) {
  return (
    <BottomSheet open={open} onClose={onClose} label="Notifications">
      <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em] mb-3">Notifications</h2>
      {notices.length === 0 ? (
        <p className="text-secondary text-[15px] pb-4">You are all caught up. News about your partner, and answers to your feedback, will show here.</p>
      ) : (
        <ul className="fp-glass rounded-[22px] px-[18px] py-1">
          {notices.map((n) => {
            const Icon = ICON[n.kind]
            const { title, text } = noticeText(n)
            return (
              <li key={n.id}>
                <button type="button" onClick={() => (n.token ? onAnswer(n.token) : n.share_kind ? onPartner() : onClose())} className="w-full flex items-start gap-3.5 py-3.5 text-left active:opacity-60 transition-opacity duration-[var(--duration-quick)]">
                  <span className={clsx('w-10 h-10 rounded-full flex items-center justify-center shrink-0', n.kind === 'declined' || n.kind === 'stopped' ? 'bg-surface text-secondary' : 'bg-accent-soft text-accent-ink')}>
                    <Icon size={18} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-white text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">{title}</span>
                    <span className="block text-secondary text-[14px] leading-snug mt-0.5">{text}</span>
                    {n.token && <span className="inline-flex items-center h-9 px-4 mt-2.5 rounded-full fp-action text-[14px] font-semibold">See the invite</span>}
                  </span>
                  <span className="flex flex-col items-end gap-2 shrink-0">
                    <span className="text-tertiary text-[13px] leading-5">{noticeTime(n)}</span>
                    {!n.seen && <span className="w-2 h-2 rounded-full bg-danger" role="img" aria-label="New" />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </BottomSheet>
  )
}
