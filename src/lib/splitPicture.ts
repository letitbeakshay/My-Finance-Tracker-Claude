import { summarize, type Split, type SplitEvent } from './splits'

/**
 * The picture sent along with a split: what was paid for, the total, how many friends still owe and how much.
 * Drawn on the phone or computer itself; nothing is uploaded. The phone app draws the same card natively.
 */
export interface SplitPictureText {
  title: string
  place?: string
  total: string
  /** "2 people still to pay", or that everyone has. */
  owing: string
  amount: string
  settled: boolean
}

export const PICTURE_FOOTER = 'from the Faithful Portion app'

export function splitPictureText(split: Split, events: SplitEvent[], money: (n: number) => string): SplitPictureText {
  const sum = summarize(split, events)
  const left = sum.owing - sum.done
  return {
    title: split.title,
    place: split.place,
    total: money(split.total),
    owing: left === 0 ? 'Everyone has paid' : `${left} ${left === 1 ? 'person' : 'people'} still to pay`,
    amount: money(sum.toCome),
    settled: left === 0,
  }
}

/** The web app's Geist, or the phone app's web build, which has one family per weight. */
const FACES = { 400: 'Geist_400Regular', 500: 'Geist_500Medium', 600: 'Geist_600SemiBold' } as const
const face = (weight: 400 | 500 | 600, size: number) => `${weight} ${size}px "Geist Variable", "${FACES[weight]}", -apple-system, system-ui, sans-serif`

const SIZE = 1080
const INK = '#1F2D27'
const MUTED = '#5B655F'

function loadImage(url: string) {
  return new Promise<HTMLImageElement | null>((done) => {
    const img = new Image()
    img.onload = () => done(img)
    img.onerror = () => done(null)
    img.src = url
  })
}

export async function drawSplitPicture(t: SplitPictureText, logoUrl: string): Promise<File> {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const c = canvas.getContext('2d')
  if (!c) throw new Error('This browser cannot draw pictures.')
  const [logo] = await Promise.all([loadImage(logoUrl), ...([400, 500, 600] as const).map((w) => document.fonts?.load(face(w, 40)).catch(() => []))])

  const box = (x: number, y: number, w: number, h: number, r: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  const text = (s: string, x: number, y: number, weight: 400 | 500 | 600, size: number, color: string, align: CanvasTextAlign = 'left') => {
    c.font = face(weight, size)
    c.fillStyle = color
    c.textAlign = align
    c.fillText(s, x, y)
  }
  /** The largest size, down to `min`, at which the text fits. */
  const fit = (s: string, weight: 400 | 500 | 600, size: number, min: number, width: number) => {
    let n = size
    for (c.font = face(weight, n); n > min && c.measureText(s).width > width; c.font = face(weight, n)) n -= 2
    return n
  }
  const cut = (s: string, width: number) => {
    if (c.measureText(s).width <= width) return s
    let out = s
    while (out.length > 1 && c.measureText(`${out}…`).width > width) out = out.slice(0, -1)
    return `${out.trimEnd()}…`
  }

  c.fillStyle = '#DCECE2'
  c.fillRect(0, 0, SIZE, SIZE)
  box(64, 64, 952, 816, 56, '#FFFFFF')

  const x = 128
  const width = 824
  text('We split', x, 172, 500, 38, MUTED)
  const titleSize = fit(t.title, 600, 84, 54, width)
  text(cut(t.title, width), x, 264, 600, titleSize, INK)
  if (t.place) {
    c.font = face(400, 38)
    text(cut(t.place, width), x, 326, 400, 38, MUTED)
  }

  text('Total bill', x, 440, 500, 38, MUTED)
  text(t.total, x, 548, 600, fit(t.total, 600, 108, 60, width), INK)

  box(112, 612, 856, 220, 40, '#317352')
  text(t.owing, 156, 690, 500, 38, '#D5E8DC')
  if (t.settled) text('Thank you!', 156, 786, 600, 80, '#FFFFFF')
  else text(t.amount, 156, 790, 600, fit(t.amount, 600, 88, 50, 768), '#FFFFFF')

  // The logo and where it is from, centred as one line.
  c.font = face(500, 36)
  const words = c.measureText(PICTURE_FOOTER).width
  const mark = logo ? 72 : 0
  const gap = logo ? 20 : 0
  const from = (SIZE - (mark + gap + words)) / 2
  if (logo) {
    c.save()
    c.beginPath()
    c.roundRect(from, 944, 72, 72, 18)
    c.clip()
    c.drawImage(logo, from, 944, 72, 72)
    c.restore()
  }
  text(PICTURE_FOOTER, from + mark + gap, 992, 500, 36, INK)

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) throw new Error('Could not make the picture.')
  return new File([blob], 'split.png', { type: 'image/png' })
}

/** True when this browser can hand a picture to WhatsApp and other apps (phones; most computers cannot). */
export function canSharePicture(file: File | null) {
  return !!file && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [file] })
}

/**
 * Opens the phone's share list with the picture and the message together. Some apps keep only the picture, so the
 * message is copied as well, ready to paste. False when it was closed without sending.
 */
export async function sharePicture(file: File, message: string) {
  navigator.clipboard?.writeText(message).catch(() => undefined)
  try {
    await navigator.share({ files: [file], text: message })
    return true
  } catch (e) {
    if ((e as { name?: string }).name === 'AbortError') return false
    throw e
  }
}
