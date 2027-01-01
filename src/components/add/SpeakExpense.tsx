import { useCallback, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { Mic, Square } from 'lucide-react'
import { BottomSheet } from '../ui/BottomSheet'
import { Button } from '../ui/button'
import { useCategories, useExpenses, usePaymentAccounts, useSavingsPlans } from '../../hooks/useLiveData'
import { getCurrency } from '../../lib/currency'
import { canListen, KEYBOARD_MIC, listen, type Listening } from '../../lib/speech'
import { understand, type SpokenExpense } from '../../lib/spokenExpense'

interface Props {
  open: boolean
  onClose: () => void
  /** What was understood, in the order it was said. The add screen fills itself in from it. */
  onUnderstood: (expenses: SpokenExpense[], said: string) => void
}

/** Say (or type) what you spent in your own words. There is nothing to confirm here: the add screen shows it, filled in. */
export function SpeakExpense({ open, onClose, onUnderstood }: Props) {
  return (
    <BottomSheet open={open} onClose={onClose} label="Say what you spent">
      {open && <Body onUnderstood={onUnderstood} />}
    </BottomSheet>
  )
}

function Body({ onUnderstood }: Pick<Props, 'onUnderstood'>) {
  const categories = useCategories()
  const accounts = usePaymentAccounts()
  const expenses = useExpenses()
  const plans = useSavingsPlans()
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [problem, setProblem] = useState('')
  const session = useRef<Listening | null>(null)
  const heard = useRef('')

  const work = useCallback(
    (said: string) => {
      const { expenses: found, income } = understand(said, { categories: categories ?? [], expenses: expenses ?? [], accounts: accounts ?? [], plans: plans ?? [] })
      if (income) return setProblem('That sounds like money coming in. Close this and choose Income at the top to add it.')
      if (!found.length) return setProblem('I could not find an amount in that. Try something like “250 for groceries”.')
      onUnderstood(found, said.trim())
    },
    [categories, expenses, accounts, plans, onUnderstood],
  )
  const latestWork = useRef(work)
  useEffect(() => {
    latestWork.current = work
  })

  const start = useCallback(() => {
    session.current?.cancel()
    setProblem('')
    setText('')
    heard.current = ''
    const lang = navigator.language?.startsWith('en') && getCurrency().code !== 'INR' ? navigator.language : 'en-IN'
    const s = listen(lang, {
      text: (t) => {
        heard.current = t
        setText(t)
      },
      end: (why) => {
        session.current = null
        setListening(false)
        if (heard.current) latestWork.current(heard.current)
        else setProblem(why ?? 'I did not hear anything. Tap the microphone to try again.')
      },
    })
    session.current = s
    setListening(!!s)
    if (!s) setProblem(KEYBOARD_MIC)
  }, [])

  // Opening the sheet was the tap that asked for it: start listening straight away.
  useEffect(() => {
    start()
    return () => session.current?.cancel()
  }, [start])

  return (
    <>
      <h2 className="text-white text-[21px] font-bold mb-1">{listening ? 'I’m listening…' : 'Say what you spent'}</h2>
      <p className="text-secondary text-[15px] leading-snug">“250 on groceries yesterday, it’s a need, paid from {accounts?.find((a) => !a.archived && a.type === 'bank_account')?.label ?? 'my bank'}”</p>
      <div className="flex justify-center my-6">
        <button
          type="button"
          onClick={() => (listening ? session.current?.stop() : start())}
          disabled={!listening && !canListen()}
          aria-label={listening ? 'Stop listening' : 'Start listening'}
          className={clsx('relative w-[84px] h-[84px] rounded-full flex items-center justify-center active:scale-95 transition-transform disabled:bg-[var(--f-d6e2da,#d6e2da)] disabled:text-[var(--i-7e8a83,#7e8a83)]', canListen() && 'fp-action')}
        >
          {listening && <span aria-hidden className="fp-listening absolute inset-0 rounded-full" />}
          {listening ? <Square size={26} fill="currentColor" /> : <Mic size={34} />}
        </button>
      </div>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setProblem('')
        }}
        onFocus={() => {
          // Typing instead: stop listening, or it would write over what is typed.
          session.current?.cancel()
          session.current = null
          setListening(false)
        }}
        rows={2}
        aria-label="What you spent"
        placeholder="Or type it here"
        className="w-full bg-card border-0 rounded-[18px] px-[18px] py-3.5 text-white text-[16px] leading-snug placeholder:text-tertiary outline-none resize-none focus:shadow-[inset_0_0_0_2px_#317352]"
      />
      {problem && <p role="status" className="text-white text-[14px] leading-snug mt-3">{problem}</p>}
      <div className="mt-4">
        <Button onClick={() => (listening ? session.current?.stop() : work(text))} disabled={!text.trim() || !categories}>
          Continue
        </Button>
      </div>
      <p className="text-tertiary text-[12px] leading-snug mt-4 text-center">Your browser turns your voice into words (Google in Chrome, Apple in Safari). We never record or keep the sound.</p>
    </>
  )
}
