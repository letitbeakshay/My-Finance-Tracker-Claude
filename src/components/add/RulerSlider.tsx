import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { formatCurrency } from '../../lib/currency'
import { fill } from '../../lib/tones'

const W = 350
const H = 62
/** One small tick for every 50, a tall one with a label for every 500. Ten pixels between ticks. */
const PER_TICK = 50
const TICK_PX = 10
const PER_PX = PER_TICK / TICK_PX
const SNAP = 10
const MAX = 10_000_000

/**
 * The V2 ruler: drag it sideways to set an amount, the green line in the middle marks the value.
 * Arrow keys move by 10 and Page Up / Page Down by 500. Typing in the big number still works too.
 */
export function RulerSlider({ value, onChange, label = 'Drag the scale to set the amount' }: { value: number; onChange: (v: number) => void; label?: string }) {
  const drag = useRef<{ x: number; v: number; id: number } | null>(null)
  const set = (v: number) => onChange(Math.min(MAX, Math.max(0, Math.round(v / SNAP) * SNAP)))

  function down(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, v: value, id: e.pointerId }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    // The svg is drawn 350 wide but may be shown narrower: count in drawn pixels.
    const scale = W / e.currentTarget.getBoundingClientRect().width
    set(d.v + (d.x - e.clientX) * scale * PER_PX)
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === e.pointerId) drag.current = null
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: SNAP, ArrowUp: SNAP, ArrowLeft: -SNAP, ArrowDown: -SNAP, PageUp: 500, PageDown: -500 }[e.key]
    if (step === undefined) return
    e.preventDefault()
    set(value + step)
  }

  // Only the ticks that fall inside the ruler are drawn.
  const half = (W / 2) * PER_PX
  const first = Math.max(0, Math.ceil((value - half) / PER_TICK) * PER_TICK)
  const ticks: number[] = []
  for (let t = first; t <= value + half; t += PER_TICK) ticks.push(t)

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={MAX}
      aria-valuenow={value}
      aria-valuetext={formatCurrency(value)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
      className="relative self-center w-full max-w-[350px] cursor-grab active:cursor-grabbing touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
      style={{ aspectRatio: `${W} / ${H}`, maskImage: 'linear-gradient(90deg, transparent, #000 28%, #000 72%, transparent)', WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 28%, #000 72%, transparent)' }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" aria-hidden>
        {ticks.map((t) => {
          const x = W / 2 + (t - value) / PER_PX
          const major = t % 500 === 0
          return (
            <g key={t}>
              <rect x={x - 1} y={major ? 0 : 10} width={2} height={major ? 38 : 22} rx={1} fill={major ? fill('#9AA59F') : fill('#C3CDC7')} />
              {major && (
                <text x={x} y={56} textAnchor="middle" fontSize={12} fill={fill('#5B655F')} fontFamily="inherit">
                  {t >= 1000 ? `${t / 1000}k` : t}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <span className="absolute top-0 left-1/2 -translate-x-1/2 w-1 rounded-sm bg-primary" style={{ height: `${(38 / H) * 100}%` }} />
    </div>
  )
}
