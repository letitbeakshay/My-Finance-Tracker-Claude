/** Turning speech into words with the browser's own speech service. Nothing is recorded or kept by this app. */
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
  onaudiostart: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

function make(): Recognition | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return Ctor ? new Ctor() : null
}

export const canListen = () => typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)

/** Why listening stopped, in words the person can act on. */
function reason(error: string): string {
  if (error === 'not-allowed') return 'The microphone is blocked. Allow it for this site in your browser settings, or type below.'
  if (error === 'no-speech') return 'I did not hear anything. Tap the microphone to try again.'
  if (error === 'audio-capture') return 'No microphone was found. You can type below instead.'
  if (error === 'network') return 'Voice needs an internet connection. You can type below instead.'
  return KEYBOARD_MIC
}

/** Some phones (an iPhone app opened from the Home Screen, for one) do not let a web app listen; their keyboard always can. */
export const KEYBOARD_MIC = 'Voice is not available here. Tap the box below and use the microphone on your keyboard.'

export interface Listening {
  /** Enough said: turns the microphone off and uses what was heard. */
  stop: () => void
  /** Turns the microphone off and forgets what was heard. */
  cancel: () => void
}

/** Phones differ in when they stop by themselves, and some never do. So the app decides. */
const QUIET_MS = 2500
const NOTHING_MS = 10_000
const LONGEST_MS = 45_000
/** How long a browser gets to hand over the last words after being told to stop. */
const LAST_WORDS_MS = 1200

/** Turns off whatever is listening now. There is never more than one. */
let release: (() => void) | null = null
export const microphoneOff = () => release?.()

if (typeof document !== 'undefined') {
  // Leaving the app, locking the phone or closing the page: never keep listening in the background.
  document.addEventListener('visibilitychange', () => document.hidden && microphoneOff())
  window.addEventListener('pagehide', microphoneOff)
}

export function listen(lang: string, on: { text: (text: string) => void; end: (problem?: string) => void }): Listening | null {
  microphoneOff()
  const r = make()
  if (!r) return null
  r.lang = lang
  // One sentence at a time: "continuous" repeats words on Android.
  r.continuous = false
  r.interimResults = true
  r.maxAlternatives = 1
  let problem: string | undefined
  let over = false
  let quiet: ReturnType<typeof setTimeout> | undefined
  let force: ReturnType<typeof setTimeout> | undefined

  const abort = () => {
    try {
      r.abort()
    } catch {
      // Already off.
    }
  }

  /** The microphone goes off here, whatever the browser says about it, and before anything else happens. */
  function off() {
    if (over) return false
    over = true
    clearTimeout(quiet)
    clearTimeout(force)
    clearTimeout(longest)
    if (release === hush) release = null
    r!.onresult = r!.onerror = r!.onend = null
    // It may only now be starting (the permission question was still open): off again at once.
    r!.onstart = r!.onaudiostart = abort
    // "Ended" is not always off: Safari can hold on to the microphone until it is told to abort.
    abort()
    return true
  }
  const finish = () => {
    if (off()) on.end(problem)
  }
  const stop = () => {
    if (over) return
    clearTimeout(quiet)
    clearTimeout(force)
    // If "ended" never comes, do not wait for it with the microphone on.
    force = setTimeout(finish, LAST_WORDS_MS)
    try {
      r.stop()
    } catch {
      finish()
    }
  }
  const hush = finish
  const longest = setTimeout(stop, LONGEST_MS)
  release = hush

  r.onresult = (e) => {
    const results = Array.from(e.results)
    on.text(
      results
        .map((x) => x[0]?.transcript ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    clearTimeout(quiet)
    // The sentence is complete: that was all we needed the microphone for.
    if (results.length && results.every((x) => x.isFinal)) finish()
    else quiet = setTimeout(stop, QUIET_MS)
  }
  r.onerror = (e) => {
    if (e.error !== 'aborted') problem = reason(e.error)
    finish()
  }
  r.onend = finish
  // The wait for a first word starts once it is really listening, not while the permission question is open.
  r.onstart = () => {
    clearTimeout(quiet)
    quiet = setTimeout(stop, NOTHING_MS)
  }
  try {
    r.start()
  } catch {
    off()
    return null
  }
  return { stop, cancel: off }
}
