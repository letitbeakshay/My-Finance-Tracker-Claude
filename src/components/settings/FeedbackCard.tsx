import { useState } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { Check, MessageSquareHeart } from 'lucide-react'
import { SettingsRow } from './AccountCard'
import { Button } from '../ui/button'
import { BottomSheet } from '../ui/BottomSheet'
import { feedbackRepo } from '../../db/repository'

const KINDS = [
  { value: 'idea', label: 'An idea' },
  { value: 'problem', label: 'A problem' },
  { value: 'other', label: 'Something else' },
] as const

/** A way to tell us what to improve, with a short note. */
export function FeedbackCard() {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>('idea')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  function close() {
    setOpen(false)
    setSent(false)
    setError('')
    setText('')
  }

  async function send() {
    if (!text.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      await feedbackRepo.send(kind, text)
      setSent(true)
    } catch {
      setError('Could not send it. Please check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SettingsRow icon={MessageSquareHeart} label="Send feedback" onClick={() => setOpen(true)} />

      <BottomSheet open={open} onClose={close} label="Send feedback">
        {sent ? (
          <>
            <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center text-onfill mb-4">
              <Check size={28} strokeWidth={2.6} />
            </div>
            <h2 className="text-white text-[22px] font-semibold mb-1">Thank you</h2>
            <p className="text-secondary text-[15px] mb-5">We read every note.</p>
            <Button onClick={close}>Done</Button>
          </>
        ) : (
          <>
            <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em] mb-[18px]">Send feedback</h2>
            <div className="flex flex-wrap gap-2 mb-[18px]">
              {KINDS.map((k) => (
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
              placeholder="What would you like us to know?"
              className="w-full min-h-[150px] bg-card border-0 rounded-[22px] px-[18px] py-4 text-white text-[16px] placeholder:text-tertiary outline-none resize-none"
            />
            {error && <p className="text-danger text-[14px] mt-2">{error}</p>}
            <div className="mt-[22px]">
              <Button onClick={send} disabled={!text.trim() || busy} className="disabled:opacity-100 disabled:bg-[#d6e2da] disabled:text-secondary">
                {busy ? 'Sending…' : 'Send'}
              </Button>
            </div>
          </>
        )}
      </BottomSheet>
    </>
  )
}
