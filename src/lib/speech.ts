/** Turning speech into words with the browser's own speech service. Nothing is recorded or kept by this app. */
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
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
  stop: () => void
  cancel: () => void
}

export function listen(lang: string, on: { text: (text: string) => void; end: (problem?: string) => void }): Listening | null {
  const r = make()
  if (!r) return null
  r.lang = lang
  // One sentence at a time: phones stop by themselves at the pause, and "continuous" repeats words on Android.
  r.continuous = false
  r.interimResults = true
  r.maxAlternatives = 1
  let problem: string | undefined
  let over = false
  const finish = () => {
    if (over) return
    over = true
    on.end(problem)
  }
  r.onresult = (e) => {
    if (over) return
    on.text(
      Array.from(e.results)
        .map((x) => x[0]?.transcript ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
  }
  r.onerror = (e) => {
    if (e.error !== 'aborted') problem = reason(e.error)
  }
  r.onend = finish
  try {
    r.start()
  } catch {
    return null
  }
  return {
    stop: () => r.stop(),
    cancel: () => {
      over = true
      r.abort()
    },
  }
}
