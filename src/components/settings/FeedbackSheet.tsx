import { useState } from 'react'
import { Check } from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '../ui/button'
import { BottomSheet } from '../ui/BottomSheet'
import { feedbackRepo } from '../../db/repository'
import { FEEDBACK_KINDS, FEEDBACK_NOTE, type FeedbackKind } from '../../lib/feedback'

/** Suggestions, problems and other notes to us. Opened from Home, Settings and the sidebar. */
export function FeedbackSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [kind, setKind] = useState<FeedbackKind>('idea')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  /** What was typed stays if it is closed by accident; it clears once sent. */
  function close() {
    onClose()
    setError('')
    setSent(false)
  }

  async function send() {
    if (!text.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      await feedbackRepo.send(kind, text)
      setText('')
      setSent(true)
    } catch {
      setError('Could not send it. Please check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <BottomSheet open={open} onClose={close} label="Tell us">
      {sent ? (
        <div role="status">
          <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center text-onfill mb-4">
            <Check size={28} strokeWidth={2.6} />
          </div>
          <h2 className="text-white text-[22px] font-semibold mb-1">Thank you</h2>
          <p className="text-secondary text-[15px] mb-5">{FEEDBACK_NOTE}</p>
          <Button onClick={close}>Done</Button>
        </div>
      ) : (
        <>
          <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em]">Tell us</h2>
          <p className="text-secondary text-[14px] mt-1 mb-[18px]">{FEEDBACK_NOTE}</p>
          <div className="flex flex-wrap gap-2 mb-[18px]" role="group" aria-label="What kind of note">
            {FEEDBACK_KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                onClick={() => setKind(k.value)}
                aria-pressed={kind === k.value}
                className={`h-11 px-4 rounded-full text-[14px] font-medium transition-colors duration-[var(--duration-quick)] ${kind === k.value ? 'bg-primary text-onfill' : 'bg-card text-white'}`}
              >
                {k.label}
              </button>
            ))}
          </div>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={4000}
            rows={5}
            aria-label="Your note"
            placeholder={FEEDBACK_KINDS.find((k) => k.value === kind)?.hint}
            className="w-full min-h-[150px] bg-card border-0 rounded-[22px] px-[18px] py-4 text-white text-[16px] placeholder:text-tertiary outline-none resize-none"
          />
          {error && <p role="alert" className="text-danger text-[14px] mt-2">{error}</p>}
          <div className="mt-[22px]">
            <Button onClick={send} disabled={!text.trim() || busy} className="disabled:opacity-100 disabled:bg-[var(--f-d6e2da,#d6e2da)] disabled:text-secondary">
              {busy ? 'Sending…' : 'Send'}
            </Button>
          </div>
        </>
      )}
    </BottomSheet>
  )
}
