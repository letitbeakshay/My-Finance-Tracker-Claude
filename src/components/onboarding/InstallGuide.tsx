import { useEffect, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronLeft, ChevronRight, Copy, Bookmark, Download, EllipsisVertical, Monitor, Share, SquarePlus, Zap, Maximize2 } from 'lucide-react'
import { APP_NAME } from '../../lib/config'
import { installPlatform, promptInstall, useInstall, type InstallPlatform } from '../../lib/install'
import { Button } from '../ui/button'

const ICON = `${import.meta.env.BASE_URL}icon-192.png`

interface Step {
  title: string
  text: string
  icon: ReactNode
}

const STEPS: Record<Exclude<InstallPlatform, 'other'>, Step[]> = {
  ios: [
    { title: 'Tap Share', text: 'The square with an arrow, at the bottom of Safari (top right on iPad). On the newest iPhones, tap ••• first.', icon: <Share size={18} /> },
    { title: 'Choose “Add to Home Screen”', text: 'Scroll down the list a little if you do not see it.', icon: <SquarePlus size={18} /> },
    { title: 'Tap Add', text: `${APP_NAME} appears on your home screen. Open it from there from now on.`, icon: <Check size={18} /> },
  ],
  android: [
    { title: 'Tap the ⋮ menu', text: 'Top right of Chrome.', icon: <EllipsisVertical size={18} /> },
    { title: 'Tap “Install app”', text: 'Some phones call it “Add to Home screen”.', icon: <Download size={18} /> },
    { title: 'Tap Install', text: `${APP_NAME} appears with your other apps. Open it from there from now on.`, icon: <Check size={18} /> },
  ],
  'mac-safari': [
    { title: 'Open the File menu', text: 'In the menu bar at the top of the screen.', icon: <Monitor size={18} /> },
    { title: 'Choose “Add to Dock…”', text: 'Needs Safari 17 or newer.', icon: <SquarePlus size={18} /> },
    { title: 'Click Add', text: `${APP_NAME} sits in your Dock and opens in its own window.`, icon: <Check size={18} /> },
  ],
  desktop: [
    { title: 'Find the install button', text: 'At the right end of the address bar, or in the ⋮ menu under “Cast, save and share”.', icon: <Download size={18} /> },
    { title: `Choose “Install ${APP_NAME}”`, text: 'The browser asks you to confirm.', icon: <Monitor size={18} /> },
    { title: 'Click Install', text: 'It opens in its own window and gets a place in your Dock or taskbar.', icon: <Check size={18} /> },
  ],
}

/** A small drawing of the screen for each step, with the thing to tap gently pulsing. */
function Scene({ platform, step }: { platform: Exclude<InstallPlatform, 'other'>; step: number }) {
  const phone = platform === 'ios' || platform === 'android'
  const pulse = 'relative after:absolute after:-inset-1.5 after:rounded-full after:border-2 after:border-[#a096f0] after:animate-ping'
  const lines = (
    <div className="flex flex-col gap-2 p-4 pt-5">
      <span className="h-2.5 w-1/2 rounded-full bg-border" />
      <span className="h-14 rounded-2xl bg-[linear-gradient(160deg,#18181b,#2a2a30)]" />
      <span className="h-2 w-3/4 rounded-full bg-border" />
      <span className="h-2 w-2/3 rounded-full bg-border" />
    </div>
  )
  const done = (
    <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 grid grid-cols-4 gap-2.5 content-start p-4 bg-card bg-[radial-gradient(80%_60%_at_20%_0%,rgba(246,196,160,.55),transparent),radial-gradient(80%_60%_at_90%_10%,rgba(200,190,245,.65),transparent)]">
      {Array.from({ length: 6 }, (_, i) => <span key={i} className="aspect-square rounded-[10px] bg-surface border border-border" />)}
      <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.15 }} className="flex flex-col items-center gap-1">
        <img src={ICON} alt="" className="aspect-square w-full rounded-[10px] shadow-[0_6px_16px_-6px_rgba(0,0,0,.4)]" />
        <span className="text-[8px] text-white font-medium truncate w-full text-center">Faithful</span>
      </motion.span>
    </motion.div>
  )

  return (
    <div
      aria-hidden
      className={clsx(
        'relative mx-auto overflow-hidden bg-card shadow-card',
        phone ? 'w-[180px] h-[300px] rounded-[32px] border-[6px] border-[#141416] dark:border-[#3a3a42]' : 'w-full max-w-[340px] h-[200px] rounded-2xl border border-border',
      )}
    >
      {/* Browser chrome */}
      {platform === 'android' && (
        <div className="flex items-center gap-2 h-9 px-2.5 border-b border-border bg-surface">
          <span className="flex-1 h-5 rounded-full bg-card text-[8px] text-tertiary flex items-center px-2 truncate">faithfulportion.site/app</span>
          <span className={clsx('w-5 h-5 rounded-full flex items-center justify-center text-white', step === 0 && pulse)}><EllipsisVertical size={13} /></span>
        </div>
      )}
      {(platform === 'desktop' || platform === 'mac-safari') && (
        <div className="flex items-center gap-2 h-9 px-3 border-b border-border bg-surface">
          {platform === 'mac-safari' ? (
            <span className={clsx('text-[10px] font-semibold px-1.5 py-0.5 rounded', step === 0 && pulse)}>File</span>
          ) : (
            <span className="flex gap-1"><span className="w-2 h-2 rounded-full bg-[#ff5f57]" /><span className="w-2 h-2 rounded-full bg-[#febc2e]" /><span className="w-2 h-2 rounded-full bg-[#28c840]" /></span>
          )}
          <span className="flex-1 h-5 rounded-full bg-card text-[9px] text-tertiary flex items-center justify-between px-2.5">
            faithfulportion.site/app
            {platform === 'desktop' && <span className={clsx('rounded-full', step === 0 && pulse)}><Download size={11} /></span>}
          </span>
        </div>
      )}

      <div className={clsx('relative', phone ? 'h-[calc(100%-36px)]' : 'h-[calc(100%-36px)]')}>
        {lines}
        <AnimatePresence>
          {/* iPhone share sheet / Android menu / desktop menus */}
          {step === 1 && (
            <motion.div
              key="menu"
              initial={phone && platform === 'ios' ? { y: '100%' } : { opacity: 0, scale: 0.95 }}
              animate={phone && platform === 'ios' ? { y: 0 } : { opacity: 1, scale: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className={clsx(
                'absolute bg-card border border-border shadow-[0_12px_30px_-10px_rgba(0,0,0,.3)] flex flex-col text-[10px] font-medium',
                platform === 'ios' ? 'inset-x-0 bottom-0 rounded-t-2xl p-2.5 gap-1.5' : platform === 'android' ? 'top-1 right-1 w-[130px] rounded-xl p-1.5 gap-0.5' : 'top-1 left-2 w-[160px] rounded-lg p-1.5 gap-0.5',
              )}
            >
              {platform === 'ios' && (
                <>
                  <span className="flex items-center justify-between rounded-lg bg-surface px-2.5 h-7">Copy <Copy size={11} /></span>
                  <span className="flex items-center justify-between rounded-lg bg-surface px-2.5 h-7">Add Bookmark <Bookmark size={11} /></span>
                  <span className={clsx('flex items-center justify-between rounded-lg px-2.5 h-7 bg-accent-soft ring-2 ring-[#a096f0]')}>Add to Home Screen <SquarePlus size={11} /></span>
                </>
              )}
              {platform === 'android' && ['New tab', 'Bookmarks', 'Install app', 'Settings'].map((x) => (
                <span key={x} className={clsx('px-2 h-6 flex items-center rounded-md', x === 'Install app' && 'bg-accent-soft ring-2 ring-[#a096f0]')}>{x}</span>
              ))}
              {platform === 'mac-safari' && ['New Window', 'Open File…', 'Add to Dock…', 'Close Tab'].map((x) => (
                <span key={x} className={clsx('px-2 h-6 flex items-center rounded-md', x === 'Add to Dock…' && 'bg-accent-soft ring-2 ring-[#a096f0]')}>{x}</span>
              ))}
              {platform === 'desktop' && (
                <span className="p-2 flex flex-col gap-2">
                  <span className="flex items-center gap-2"><img src={ICON} alt="" className="w-6 h-6 rounded-md" /> Install {APP_NAME}?</span>
                  <span className="self-end px-3 h-6 rounded-full bg-primary text-on-primary flex items-center ring-2 ring-[#a096f0]">Install</span>
                </span>
              )}
            </motion.div>
          )}
          {/* The confirm dialog */}
          {step === 2 && platform !== 'desktop' && (
            <motion.div
              key="confirm"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              className="absolute inset-x-2 top-3 rounded-2xl bg-card border border-border shadow-[0_12px_30px_-10px_rgba(0,0,0,.3)] p-3 flex flex-col gap-2.5 text-[10px]"
            >
              <span className="flex items-center justify-between">
                <span className="text-tertiary">Cancel</span>
                <span className={clsx('px-2.5 h-5 rounded-full bg-primary text-on-primary font-semibold flex items-center', pulse)}>{platform === 'android' ? 'Install' : 'Add'}</span>
              </span>
              <span className="flex items-center gap-2">
                <img src={ICON} alt="" className="w-8 h-8 rounded-lg" />
                <span className="flex flex-col"><span className="font-semibold">{APP_NAME}</span><span className="text-tertiary">faithfulportion.site</span></span>
              </span>
            </motion.div>
          )}
          {step === 2 && platform === 'desktop' && (
            <motion.div key="window" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="absolute inset-3 rounded-xl bg-card border border-border shadow-[0_12px_30px_-10px_rgba(0,0,0,.3)] flex items-center justify-center gap-2 text-[11px] font-semibold">
              <img src={ICON} alt="" className="w-7 h-7 rounded-lg" /> {APP_NAME}, in its own window
            </motion.div>
          )}
          {step === 3 && done}
        </AnimatePresence>
      </div>

      {platform === 'ios' && step < 3 && (
        <div className="absolute inset-x-0 bottom-0 h-9 border-t border-border bg-surface flex items-center justify-around text-tertiary">
          <ChevronLeft size={13} />
          <ChevronRight size={13} />
          <span className={clsx('rounded-full text-[#007aff]', step === 0 && pulse)}><Share size={13} /></span>
          <Bookmark size={12} />
          <span className="w-3 h-3 rounded-[3px] border border-current" />
        </div>
      )}
    </div>
  )
}

/**
 * Walks a person through putting the app on their home screen (or Dock): a one-tap install where the
 * browser offers one, otherwise the steps for their device, acted out on a small drawing of the screen.
 */
export function InstallGuide({ onInstalled }: { onInstalled?: () => void }) {
  const { canPrompt, standalone } = useInstall()
  const [platform] = useState(installPlatform)
  const [step, setStep] = useState(0)
  const [auto, setAuto] = useState(true)
  const [busy, setBusy] = useState(false)

  // Play the steps on a loop until the person taps one.
  useEffect(() => {
    if (!auto || platform === 'other') return
    const id = setTimeout(() => setStep((s) => (s + 1) % 4), step === 3 ? 2600 : 2200)
    return () => clearTimeout(id)
  }, [auto, step, platform])

  async function install() {
    setBusy(true)
    try {
      if (await promptInstall()) onInstalled?.()
    } finally {
      setBusy(false)
    }
  }

  const perks = (
    <div className="grid grid-cols-3 gap-2 mt-5">
      {[
        { icon: Zap, text: 'One tap to open' },
        { icon: Maximize2, text: 'Full screen' },
        { icon: Download, text: 'No app store' },
      ].map(({ icon: Icon, text }) => (
        <span key={text} className="flex flex-col items-center gap-1.5 rounded-2xl bg-surface border border-border py-3 text-[12px] text-secondary text-center">
          <Icon size={17} className="text-white" />
          {text}
        </span>
      ))}
    </div>
  )

  if (standalone) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-card border border-border p-4">
        <img src={ICON} alt="" className="w-11 h-11 rounded-xl" />
        <span>
          <span className="block text-white text-[15px] font-semibold">Installed</span>
          <span className="block text-secondary text-[14px]">You are using {APP_NAME} as an app.</span>
        </span>
      </div>
    )
  }

  if (canPrompt) {
    return (
      <div>
        <div className="flex items-center gap-3.5 rounded-2xl bg-card border border-border p-4">
          <img src={ICON} alt="" className="w-14 h-14 rounded-2xl shadow-[0_8px_20px_-10px_rgba(0,0,0,.4)]" />
          <span>
            <span className="block text-white text-[16px] font-semibold">{APP_NAME}</span>
            <span className="block text-secondary text-[14px]">faithfulportion.site</span>
          </span>
        </div>
        {perks}
        <div className="mt-5">
          <Button onClick={install} disabled={busy}>
            <Download size={18} /> Install {APP_NAME}
          </Button>
        </div>
      </div>
    )
  }

  if (platform === 'other') {
    return (
      <div>
        {perks}
        <p className="text-secondary text-[15px] leading-relaxed mt-5">
          This browser cannot install apps. Open this page in <span className="text-white font-semibold">Safari</span> on an iPhone or iPad, or in{' '}
          <span className="text-white font-semibold">Chrome</span> on Android or a computer, and you will see how.
        </p>
      </div>
    )
  }

  const steps = STEPS[platform]
  return (
    <div>
      <Scene platform={platform} step={step} />
      <ol className="flex flex-col gap-2 mt-5">
        {steps.map((s, i) => {
          const on = step === i || (step === 3 && i === 2)
          return (
            <li key={s.title}>
              <button
                type="button"
                onClick={() => {
                  setAuto(false)
                  setStep(i)
                }}
                aria-current={on ? 'step' : undefined}
                className={clsx(
                  'w-full flex gap-3 text-left rounded-2xl border p-3.5 transition-colors duration-[var(--duration-fast)]',
                  on ? 'bg-card border-primary/70 shadow-card' : 'bg-surface/60 border-border',
                )}
              >
                <span className={clsx('w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[14px] font-semibold transition-colors', on ? 'bg-primary text-on-primary' : 'bg-card border border-border text-secondary')}>
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-white text-[15px] font-semibold">{s.title}<span className="text-tertiary">{s.icon}</span></span>
                  <span className="block text-secondary text-[13.5px] leading-snug mt-0.5">{s.text}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {platform === 'ios' && (
        <p className="text-tertiary text-[12.5px] mt-3 leading-relaxed">Using Chrome on iPhone? Tap the Share button in its address bar; the rest is the same.</p>
      )}
    </div>
  )
}
