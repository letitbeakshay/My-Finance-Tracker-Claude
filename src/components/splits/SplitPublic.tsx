import { useCallback, useEffect, useState } from 'react'
import clsx from 'clsx'
import { format, parseISO } from 'date-fns'
import { Check, Loader2, SmartphoneNfc, X } from 'lucide-react'
import { Btn, Card, DarkCard, H2, INK, MUTED, PALE } from '../insights/v2'
import { Avatar, MINT_TINT, Pill } from './parts'
import { formatCurrency, setCurrency } from '../../lib/currency'
import { friendlyAuthError, EMAIL_RE } from '../../lib/accounts'
import { supabase } from '../../lib/supabaseClient'
import { appUrl } from '../../lib/env'
import { inSentence, markPaid, methodLabel, openSharedSplit, type OpenedSplit, type PaidNote } from '../../lib/splits'
import { PAID_METHOD_LABEL } from '../../lib/splitLook'
import { useTopTint, TOP_TINT } from '../../lib/topTint'

type View = 'split' | 'signin' | 'paid'

/**
 * What a friend sees when they open a split link: their share, who was there, and "I have paid this".
 * No sign-in to look; signing in (an emailed code) only to say they paid, so the owner knows it was really them.
 */
export function SplitPublicPage({ token, person, splitKey }: { token: string; person: string | null; splitKey: string }) {
  useTopTint(TOP_TINT.mint)
  const [data, setData] = useState<OpenedSplit | null | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  const [view, setView] = useState<View>('split')

  const load = useCallback(async () => {
    try {
      const got = await openSharedSplit(token, person, splitKey)
      if (got) setCurrency(got.split.currency)
      setData(got)
    } catch {
      setFailed(true)
    }
  }, [token, person, splitKey])

  useEffect(() => {
    void load()
    const { data: sub } = supabase.auth.onAuthStateChange(() => void load())
    return () => sub.subscription.unsubscribe()
  }, [load])

  const shell = (children: React.ReactNode, right?: React.ReactNode) => (
    <div className="fixed inset-0 fp-page z-[100] overflow-y-auto">
      <div className="w-full max-w-[480px] mx-auto px-5 pt-[max(16px,env(safe-area-inset-top))] pb-10 flex flex-col gap-4">
        <header className="flex items-center justify-between h-12 mb-2">
          <span className="flex items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" width={32} height={32} className="w-8 h-8 rounded-[10px]" />
            <span className="text-[16px] font-semibold" style={{ color: INK }}>Faithful Portion</span>
          </span>
          {right}
        </header>
        {children}
      </div>
    </div>
  )

  if (failed) return shell(<Card><p className="text-[15px]" style={{ color: MUTED }}>Could not open this split. Please check your connection and try again.</p><Btn size="lg" onClick={() => { setFailed(false); void load() }}>Try again</Btn></Card>)
  if (data === undefined) return shell(<div className="flex justify-center py-20"><Loader2 className="animate-spin" color={MUTED} /></div>)
  if (data === null)
    return shell(
      <Card gap={8}>
        <h1 className={H2}>This split is not available</h1>
        <p className="text-[15px] leading-[1.45]" style={{ color: MUTED }}>The link may be incomplete, or the person who shared it has removed it. Ask them to send it again.</p>
      </Card>,
    )

  const s = data.split
  const owner = s.people.find((p) => p.me)
  const ownerName = owner?.name ?? 'Your friend'
  const you = s.people.find((p) => p.id === person)
  const share = you?.share ?? 0
  const mine = data.events.filter((e) => e.person === person)
  const received = mine.some((e) => e.kind === 'received')
  const lastPaid = [...mine].reverse().find((e) => e.kind === 'paid' || e.kind === 'not_received')
  const saidPaid = lastPaid?.kind === 'paid'
  const date = format(parseISO(s.date), 'd MMM')
  const signedIn = !!data.me
  const payer = s.people.find((p) => p.id === s.paidBy)
  const youPaidBill = payer?.id === person

  const who = signedIn ? (
    <span className="flex items-center gap-2">
      <Avatar name={data.me!.name} size={32} />
      <span className="text-[15px] font-semibold" style={{ color: INK }}>{data.me!.name}</span>
    </span>
  ) : view === 'signin' ? (
    <button type="button" aria-label="Close" onClick={() => setView('split')} className="w-11 h-11 rounded-full bg-[#fff] flex items-center justify-center" style={{ color: INK }}><X size={20} /></button>
  ) : (
    <button type="button" onClick={() => setView('signin')} className="h-10 px-4 rounded-[20px] bg-[#EDF3EF] text-[15px] font-semibold" style={{ color: INK }}>Sign in</button>
  )

  if (view === 'signin' || (view === 'paid' && !saidPaid && !received))
    return shell(
      <MarkPaid
        owner={ownerName}
        signedIn={signedIn}
        onDone={async (note) => {
          if (!person) throw new Error('Please open the link you were sent.')
          await markPaid(token, person, splitKey, note)
          await load()
          setView('paid')
        }}
      />,
      who,
    )

  if (view === 'paid' || (saidPaid && !received) || received) {
    const status = received ? 'received' : 'waiting'
    return shell(
      <>
        <div className="flex flex-col items-center text-center gap-2 mt-6">
          <span className="w-20 h-20 rounded-full bg-[#E3EFE8] flex items-center justify-center"><Check size={28} color="#317352" /></span>
          <h1 className="text-[28px] font-semibold tracking-[-0.025em] mt-4" style={{ color: INK }}>{received ? `${ownerName} received it` : 'Marked as paid'}</h1>
          <p className="text-[15px] leading-[1.45] max-w-[300px]" style={{ color: MUTED }}>{received ? 'Your share of this split is all done. Thank you!' : `We told ${ownerName}. It shows as done once they confirm.`}</p>
        </div>
        <Card gap={12} className="mt-4">
          <div className="flex justify-between text-[15px]"><span style={{ color: MUTED }}>{s.title}, {date}</span><span className="font-semibold tabular-nums" style={{ color: INK }}>{formatCurrency(share)}</span></div>
          <div className="flex justify-between items-center text-[15px]"><span style={{ color: MUTED }}>Status</span>{status === 'received' ? <Pill tone="green">Received</Pill> : <Pill tone="blue">Waiting for {ownerName}</Pill>}</div>
        </Card>
        <section className="rounded-[22px] p-[18px] flex flex-col gap-2 shadow-[0_1px_3px_rgba(31,45,39,0.05)]" style={{ background: MINT_TINT }}>
          <h2 className="text-[17px] font-semibold" style={{ color: INK }}>Keep every split in one place</h2>
          <p className="text-[14px] leading-[1.45]" style={{ color: MUTED }}>See what you owe and what friends owe you, and plan your month, with Faithful Portion.</p>
          <a href={appUrl()} className="mt-2 h-12 rounded-[24px] bg-[rgba(255,255,255,0.7)] flex items-center justify-center text-[16px] font-semibold" style={{ color: INK }}>Open the app</a>
        </section>
        {saidPaid && !received && <button type="button" onClick={() => setView('split')} className="h-11 text-[15px] font-semibold" style={{ color: '#317352' }}>See the split</button>}
      </>,
      who,
    )
  }

  return shell(
    <>
      <div className="flex items-center gap-3">
        <Avatar name={ownerName} grey size={48} />
        <span className="flex flex-col min-w-0">
          <span className="text-[17px] font-semibold" style={{ color: INK }}>{ownerName} shared a split with you</span>
          <span className="text-[14px]" style={{ color: MUTED }}>{date}{s.place ? `, ${s.place}` : ''}</span>
        </span>
      </div>
      <DarkCard gap={6}>
        <p className="text-[15px]" style={{ color: PALE }}>{you ? 'Your share' : 'The bill'}</p>
        <p className="text-[clamp(40px,13vw,52px)] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">{formatCurrency(you ? share : s.total)}</p>
        <p className="text-[15px] font-semibold text-[#fff]">
          of a {formatCurrency(s.total)} {inSentence(s.title)}, split {s.method === 'equal' ? `equally by ${s.people.length}` : `by ${methodLabel[s.method].toLowerCase()}`}
        </p>
      </DarkCard>
      <Card gap={4}>
        <h2 className={clsx(H2, 'mb-2')}>Who was there</h2>
        {s.people.map((p) => (
          <div key={p.id} className="flex items-center gap-3 min-h-[54px]">
            <Avatar name={p.name} grey={p.me} size={36} />
            <span className="flex-1 min-w-0 text-[15px] font-semibold truncate" style={{ color: INK }}>
              {p.name}
              {p.id === s.paidBy ? ', paid the bill' : ''}
              {p.id === person ? ', you' : ''}
            </span>
            <span className="text-[15px] font-semibold tabular-nums" style={{ color: INK }}>{formatCurrency(p.share)}</span>
          </div>
        ))}
      </Card>
      {you && !youPaidBill && (
        <>
          <Card className="flex-row! items-center gap-3!">
            <span className="w-[42px] h-[42px] rounded-full bg-[#E3E9FA] text-[#4A63B8] flex items-center justify-center shrink-0"><SmartphoneNfc size={19} /></span>
            <span className="flex flex-col min-w-0">
              <span className="text-[15px] font-semibold" style={{ color: INK }}>Pay {payer?.name ?? ownerName}</span>
              <span className="text-[13px]" style={{ color: MUTED }}>Use any UPI app or cash, like you usually do</span>
            </span>
          </Card>
          <Btn size="lg" onClick={() => setView(signedIn ? 'paid' : 'signin')}><Check size={18} /> I have paid this</Btn>
        </>
      )}
      <p className="text-[13px] text-center leading-[1.45] px-4" style={{ color: MUTED }}>Anyone with this link can see this split only. Signing in is needed just to mark it as paid.</p>
    </>,
    who,
  )
}

function MarkPaid({ owner, signedIn, onDone }: { owner: string; signedIn: boolean; onDone: (note: PaidNote) => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [method, setMethod] = useState<PaidNote['method']>('upi')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(job: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await job()
    } catch (e) {
      const friendly = friendlyAuthError(e as { message?: string })
      const raw = (e as { message?: string }).message
      setError(friendly.startsWith('Something went wrong') && raw ? raw : friendly)
    } finally {
      setBusy(false)
    }
  }

  async function sendCode() {
    if (!EMAIL_RE.test(email.trim())) return setError('Please enter your email address.')
    await run(async () => {
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, emailRedirectTo: appUrl() } })
      if (error) throw error
      setSent(true)
    })
  }

  async function submit() {
    if (!signedIn) {
      if (!sent) return sendCode()
      const clean = code.replace(/\s/g, '')
      if (!/^\d{6,10}$/.test(clean)) return setError('Enter the code from the email.')
      return run(async () => {
        const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: clean, type: 'email' })
        if (error) throw error
        await onDone({ method, note: note.trim() || undefined })
      })
    }
    return run(() => onDone({ method, note: note.trim() || undefined }))
  }

  const field = 'h-[54px] w-full rounded-[18px] bg-[#fff] px-4 text-[17px] outline-none focus:ring-2 focus:ring-[#317352]/40'
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <h1 className="text-[26px] font-semibold tracking-[-0.025em] leading-tight" style={{ color: INK }}>{signedIn ? 'Mark it as paid' : 'Sign in to mark it as paid'}</h1>
      <p className="text-[15px] leading-[1.45] -mt-2" style={{ color: MUTED }}>
        {signedIn ? `${owner} confirms it once the money shows up.` : `So ${owner} knows it was really you. It takes a few seconds, and you do not need to set up anything else.`}
      </p>
      {!signedIn && (
        <label className="flex flex-col gap-2 text-[14px] font-semibold" style={{ color: INK }}>
          Email
          <input value={email} onChange={(e) => { setEmail(e.target.value); setSent(false) }} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" className={field} style={{ color: INK }} />
        </label>
      )}
      {!signedIn && sent && (
        <label className="flex flex-col gap-2 text-[14px] font-semibold" style={{ color: INK }}>
          Code we sent you
          <input value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, '').slice(0, 12))} inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="123456" className={clsx(field, 'text-[22px] tracking-[0.3em] text-center')} style={{ color: INK }} />
        </label>
      )}
      {(signedIn || sent) && (
        <>
          <p className="text-[14px] font-semibold" style={{ color: INK }}>How did you pay?</p>
          <div className="flex flex-wrap gap-2 -mt-2">
            {(['upi', 'cash', 'bank_transfer'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMethod(m)} aria-pressed={method === m} className="h-10 px-4 rounded-[20px] text-[15px] font-semibold" style={method === m ? { background: '#317352', color: '#fff' } : { background: '#fff', color: INK }}>
                {PAID_METHOD_LABEL[m]}
              </button>
            ))}
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder={`A note for ${owner} (optional)`} className={clsx(field, 'text-[15px]')} style={{ color: INK }} />
        </>
      )}
      {error && <p role="alert" className="text-[14px] text-[#B9432F]">{error}</p>}
      <button type="submit" disabled={busy} className="flex items-center justify-center gap-2 h-[54px] rounded-[27px] text-[16px] font-semibold text-[#fff] disabled:opacity-60" style={{ background: 'linear-gradient(180deg, #3D8A60 0%, #2B6748 100%)', boxShadow: 'inset 0 1px 0 rgba(214,245,190,0.55), 0 4px 12px rgba(39,85,66,0.20)' }}>
        {busy && <Loader2 size={18} className="animate-spin" />}
        {signedIn || sent ? 'Mark as paid' : 'Email me a code'}
      </button>
      {sent && !signedIn && <button type="button" onClick={() => void sendCode()} className="h-11 text-[15px] font-semibold" style={{ color: '#317352' }}>Send a new code</button>}
    </form>
  )
}
