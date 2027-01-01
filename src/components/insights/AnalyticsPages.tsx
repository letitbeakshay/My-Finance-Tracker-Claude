/** The Overview and Categories pages of Analytics, as on the V2 boards (canvas: New: Analytics, charts). */
import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { endOfMonth, format, isSameDay, isSameMonth, min as earliest, parseISO, subDays, subMonths } from 'date-fns'
import { Check, Sprout, TriangleAlert, X } from 'lucide-react'
import { formatCurrency } from '../../lib/currency'
import { regretExpenses } from '../../lib/analytics'
import { PAYMENT_METHOD_ICONS } from '../../lib/paymentIcons'
import { VERSES } from '../../lib/scripture'
import { PAYMENT_METHOD_LABELS, type Category, type Expense, type PaymentMethod } from '../../types'
import { CategoryIcon } from '../ui/CategoryIcon'
import { Card, DARK_BG, GREEN, H2, KindDisc, LegendRow, ListRow, PieceBar, RING_COLORS, RING_OTHER, Seg, ShareBar, TYPE_COLOR } from './v2'
import { fill } from '../../lib/tones'

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

export interface TypeSplit {
  needs: number
  wants: number
  savings: number
  giving: number
  needsPct: number
  wantsPct: number
  savingsPct: number
  givingPct: number
}

/* --------------------------------------------------------------------- Overview */

export function OverviewPage({ month, monthExpenses, personal, months, spent, income, breakdown, topCats, categoryMap }: {
  month: Date
  monthExpenses: Expense[]
  personal: Expense[]
  months: { label: string; income: number; spent: number }[]
  spent: number
  income: number
  breakdown: TypeSplit
  topCats: { categoryId: string; amount: number }[]
  categoryMap: Map<string, Category>
}) {
  return (
    <div className="fp-cols">
      <div className="fp-col">
      <KeptCard spent={spent} income={income} />
      <SpendingCard month={month} personal={personal} />
      </div>
      <div className="fp-col">
      <IncomeAndSpending months={months} />
      <WhereItWent breakdown={breakdown} />
      <Card>
        <h2 className={H2}>Top categories</h2>
        {topCats.length === 0 && <p className="text-[14px] text-secondary">Nothing spent this month yet.</p>}
        {topCats.slice(0, 5).map((t) => {
          const c = categoryMap.get(t.categoryId)
          const p = pct(t.amount, spent)
          return (
            <div key={t.categoryId} className="flex items-center gap-3.5">
              <span className="text-white shrink-0 w-[22px] flex justify-center">{c ? <CategoryIcon category={c} size={20} /> : null}</span>
              <span className="flex flex-col gap-1 flex-1 min-w-0">
                <span className="flex items-center justify-between gap-3">
                  <span className="text-[15px] font-semibold text-white truncate">{c?.name ?? 'Other'}</span>
                  <span className="text-[15px] font-semibold text-white tabular-nums">{formatCurrency(t.amount)}</span>
                </span>
                <ShareBar pct={p} label={`${c?.name ?? 'Other'} ${p} percent`} />
              </span>
            </div>
          )
        })}
      </Card>
      </div>
      {monthExpenses.length === 0 && <span className="sr-only">No expenses this month yet.</span>}
    </div>
  )
}

/** "Kept from income": what is left of the month's income after spending. */
function KeptCard({ spent, income }: { spent: number; income: number }) {
  const kept = income - spent
  const keptPct = income > 0 ? Math.round((kept / income) * 100) : null
  const spentShare = income > 0 ? Math.min(100, Math.round((spent / income) * 100)) : spent > 0 ? 100 : 0
  return (
    <section
      className="rounded-[28px] px-5 py-[22px] flex flex-col gap-2.5"
      style={{ background: DARK_BG }}
    >
      <p className="text-[15px] text-[#C4DCD0]">{kept < 0 ? 'Spent more than you earned' : 'Kept from income'}</p>
      <p className="text-[56px] font-semibold leading-[1.05] tracking-[-0.045em] text-[#fff] tabular-nums">{keptPct === null ? '—' : `${keptPct}%`}</p>
      <div role="img" aria-label={`${spentShare} percent spent, ${Math.max(0, 100 - spentShare)} percent kept`} className="flex gap-1 w-full h-11">
        {spentShare > 0 && <span className="min-w-0 rounded-[14px] bg-[rgba(255,255,255,0.2)]" style={{ flex: `${spentShare} 1 0` }} />}
        {spentShare < 100 && <span className="min-w-0 rounded-[14px] bg-[#fff]" style={{ flex: `${100 - spentShare} 1 0` }} />}
      </div>
      <div className="flex items-center justify-between gap-3 text-[15px] text-[#fff]">
        <span className="font-medium">{formatCurrency(spent)} spent</span>
        <span className="font-semibold">{kept < 0 ? `${formatCurrency(-kept)} over` : `${formatCurrency(kept)} kept`}</span>
      </div>
    </section>
  )
}

/** Spending by day (the last 7 days of the month shown) or by month (the last 6). Tap a bar for its total. */
function SpendingCard({ month, personal }: { month: Date; personal: Expense[] }) {
  const [span, setSpan] = useState<'7d' | '6m'>('7d')
  const bars = useMemo(() => {
    if (span === '7d') {
      const last = earliest([endOfMonth(month), new Date()])
      return Array.from({ length: 7 }, (_, k) => {
        const d = subDays(last, 6 - k)
        const list = personal.filter((e) => isSameDay(parseISO(e.date), d))
        return { short: format(d, 'EEE'), long: format(d, 'EEEE, d MMM'), value: list.reduce((s, e) => s + e.amount, 0), count: list.length }
      })
    }
    return Array.from({ length: 6 }, (_, k) => {
      const m = subMonths(month, 5 - k)
      const list = personal.filter((e) => isSameMonth(parseISO(e.date), m))
      return { short: format(m, 'MMM'), long: format(m, 'MMMM yyyy'), value: list.reduce((s, e) => s + e.amount, 0), count: list.length }
    })
  }, [span, month, personal])
  const [picked, setPicked] = useState<number | null>(null)
  const sel = picked !== null && picked < bars.length ? picked : bars.length - 1
  const max = Math.max(...bars.map((b) => b.value), 1)
  const total = bars.reduce((s, b) => s + b.value, 0)
  const x = bars[sel]
  return (
    <Card gap={14}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={H2}>Spending</h2>
        <Seg
          label="Spending over"
          track="mint"
          tall
          value={span}
          onChange={(v) => {
            setSpan(v)
            setPicked(null)
          }}
          options={[
            ['7d', '7 days'],
            ['6m', '6 months'],
          ]}
        />
      </div>
      <p className="text-[30px] font-semibold leading-[1.05] tracking-[-0.045em] text-white tabular-nums">{formatCurrency(total)}</p>
      <div className="grid items-end min-h-[170px]" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
        {bars.map((b, k) => {
          const on = k === sel
          return (
            <button key={b.long} type="button" onClick={() => setPicked(k)} aria-pressed={on} aria-label={`${b.long}, ${formatCurrency(b.value)}`} className="flex flex-col items-center justify-end gap-2 h-[170px]">
              <span className={clsx('text-[12px] font-semibold text-white whitespace-nowrap', !on && 'invisible')}>{formatCurrency(b.value)}</span>
              <span className="block w-[30px] max-w-[80%] rounded-[10px] transition-[height] duration-[var(--duration-slow)] ease-smooth-out" style={{ height: Math.max(6, Math.round((b.value / max) * 120)), background: on ? GREEN : fill('#CBDED3') }} />
              <span className={clsx('text-[12px]', on ? 'font-semibold text-white' : 'text-secondary')}>{b.short}</span>
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 pt-3 border-t border-[var(--f-edf0ec,#edf0ec)]">
        <span className="text-[15px] font-semibold text-white whitespace-nowrap">{x.long}</span>
        <span className="text-[14px] text-secondary whitespace-nowrap">{x.count === 0 ? 'No spending' : `${formatCurrency(x.value)} on ${x.count} ${x.count === 1 ? 'expense' : 'expenses'}`}</span>
      </div>
    </Card>
  )
}

/** Six months of income (green) and spending (amber), the chosen month in full colour. */
function IncomeAndSpending({ months }: { months: { label: string; income: number; spent: number }[] }) {
  const max = Math.max(...months.flatMap((m) => [m.income, m.spent]), 1)
  const now = months[months.length - 1]
  return (
    <Card>
      <h2 className={H2}>Income and spending</h2>
      <div className="grid grid-cols-2 gap-2.5">
        {([
          ['Income', GREEN, now.income],
          ['Spent', '#CF9A4A', now.spent],
        ] as const).map(([label, color, value]) => (
          <div key={label} className="flex flex-col gap-[2px]">
            <span className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-[4px] shrink-0" style={{ background: color }} />
              <span className="text-[14px] text-secondary">{label}</span>
            </span>
            <span className="text-[20px] font-semibold leading-[1.25] tracking-[-0.015em] text-white tabular-nums">{formatCurrency(value)}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-6 items-end min-h-[170px]" role="img" aria-label={months.map((m) => `${m.label}: income ${formatCurrency(m.income)}, spent ${formatCurrency(m.spent)}`).join('; ')}>
        {months.map((m, i) => {
          const last = i === months.length - 1
          return (
            <div key={m.label + i} className="flex flex-col items-center justify-end gap-2">
              <span className="flex gap-1 items-end">
                <span className="block w-[15px] rounded-[7px]" style={{ height: Math.max(4, Math.round((m.income / max) * 120)), background: last ? GREEN : fill('#BFD8CB') }} />
                <span className="block w-[15px] rounded-[7px]" style={{ height: Math.max(4, Math.round((m.spent / max) * 120)), background: last ? '#CF9A4A' : fill('#EBD9B4') }} />
              </span>
              <span className={clsx('text-[12px]', last ? 'font-semibold text-white' : 'text-secondary')}>{m.label}</span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function WhereItWent({ breakdown: b }: { breakdown: TypeSplit }) {
  const rows = [
    ['Needs', b.needs, b.needsPct, TYPE_COLOR.need],
    ['Wants', b.wants, b.wantsPct, TYPE_COLOR.want],
    ['Savings', b.savings, b.savingsPct, TYPE_COLOR.savings],
    ['Giving', b.giving, b.givingPct, TYPE_COLOR.giving],
  ] as const
  return (
    <section className="flex flex-col gap-3.5 fp-wide-card">
      <h2 className={H2}>Where it went</h2>
      <PieceBar height={28} radius={10} label={`Needs ${b.needsPct}, wants ${b.wantsPct}, savings ${b.savingsPct}, giving ${b.givingPct} percent`} parts={rows.map(([, value, , color]) => ({ value, color }))} />
      <div className="flex flex-col gap-1">
        {rows.map(([label, amount, p, color]) => (
          <LegendRow key={label} color={color} name={label} pct={`${p}%`} amount={formatCurrency(amount)} />
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------- Categories */

export function CategoriesPage({ monthExpenses, spent, topCats, categoryMap, overall, payBreakdown, breakdown, onSelect }: {
  monthExpenses: Expense[]
  spent: number
  topCats: { categoryId: string; amount: number }[]
  categoryMap: Map<string, Category>
  overall: { status: string; pct: number; spent: number; limit: number } | null
  payBreakdown: { method: PaymentMethod; amount: number }[]
  breakdown: TypeSplit
  onSelect: (e: Expense) => void
}) {
  if (monthExpenses.length === 0) return <p className="text-center text-[15px] text-secondary py-10">No expenses this month yet.</p>
  const legend = topCats.slice(0, 5).map((t, i) => ({ name: categoryMap.get(t.categoryId)?.name ?? 'Other', amount: t.amount, color: RING_COLORS[i] }))
  const rest = topCats.slice(5).reduce((s, t) => s + t.amount, 0)
  if (rest > 0) legend.push({ name: 'Others', amount: rest, color: RING_OTHER })
  const payTotal = payBreakdown.reduce((s, p) => s + p.amount, 0)
  const regrets = regretExpenses(monthExpenses)
  return (
    <div className="fp-cols">
      <div className="fp-col">
      <section className="flex flex-col gap-[22px] fp-wide-card">
        <div className="relative self-center w-[250px] h-[250px]">
          <Ring parts={legend} total={spent} />
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
            <span className="text-[32px] font-semibold leading-[1.05] tracking-[-0.045em] text-white tabular-nums">{formatCurrency(spent)}</span>
            <span className="text-[14px] text-secondary">Total spent</span>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          {legend.map((l) => (
            <LegendRow key={l.name} color={l.color} name={l.name} pct={`${pct(l.amount, spent)}%`} amount={formatCurrency(l.amount)} />
          ))}
        </div>
      </section>

      {overall && (
        <Card gap={14}>
          <div className="flex items-center gap-3">
            <span className={clsx('w-[42px] h-[42px] rounded-full flex items-center justify-center shrink-0', overall.status === 'over' ? 'bg-[var(--f-f8eadb,#f8eadb)] text-[var(--i-9a5018,#9a5018)]' : 'bg-[var(--f-edf3ef,#edf3ef)] text-accent-ink')}>
              {overall.status === 'over' ? <TriangleAlert size={19} /> : <Sprout size={19} />}
            </span>
            <span className="flex flex-col gap-[1px] flex-1 min-w-0">
              <span className="text-[16px] font-semibold text-white">
                {overall.status === 'over' ? `You are ${Math.abs(100 - overall.pct)}% over your plan` : `You are ${Math.max(0, 100 - overall.pct)}% under your plan`}
              </span>
              <span className="text-[14px] text-secondary">
                {formatCurrency(overall.spent)} of {formatCurrency(overall.limit)} this month
              </span>
            </span>
          </div>
        </Card>
      )}

      {payBreakdown.length > 0 && (
        <Card>
          <h2 className={H2}>Payment methods</h2>
          {payBreakdown.map((b) => {
            const Icon = PAYMENT_METHOD_ICONS[b.method]
            const p = pct(b.amount, payTotal)
            return (
              <div key={b.method} className="flex flex-col gap-1">
                <span className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[15px] font-semibold text-white">
                    <Icon size={18} strokeWidth={1.8} />
                    {PAYMENT_METHOD_LABELS[b.method]}
                  </span>
                  <span className="text-[15px] font-semibold text-white tabular-nums">{formatCurrency(b.amount)}</span>
                </span>
                <ShareBar pct={p} label={`${PAYMENT_METHOD_LABELS[b.method]} ${p} percent`} />
              </div>
            )
          })}
        </Card>
      )}

      </div>
      <div className="fp-col">
      {regrets.length > 0 && (
        <section className="flex flex-col gap-2 fp-wide-card">
          <div className="flex flex-col gap-[2px]">
            <h2 className={H2}>Things you may regret</h2>
            <p className="text-[14px] text-secondary">Large “want” purchases this month</p>
          </div>
          <div>
            {regrets.map((e) => {
              const c = categoryMap.get(e.categoryId)
              return <ListRow key={e.id} icon={<KindDisc category={c} byId={categoryMap} />} name={e.notes || c?.name || 'Purchase'} sub="Want" amount={formatCurrency(e.amount)} onClick={() => onSelect(e)} />
            })}
          </div>
        </section>
      )}

      <NecessaryCard expenses={monthExpenses} categoryMap={categoryMap} onSelect={onSelect} />

      <section className="flex flex-col gap-3.5 fp-wide-card">
        <h2 className={H2}>Monthly summary</h2>
        <PieceBar
          height={44}
          radius={14}
          label={`Giving ${breakdown.givingPct}, needs ${breakdown.needsPct}, wants ${breakdown.wantsPct}, savings ${breakdown.savingsPct} percent`}
          parts={[
            { value: breakdown.givingPct, color: TYPE_COLOR.giving },
            { value: breakdown.needsPct, color: TYPE_COLOR.need },
            { value: breakdown.wantsPct, color: TYPE_COLOR.want },
            { value: breakdown.savingsPct, color: GREEN },
          ]}
        />
        <div className="grid grid-cols-4 gap-1.5">
          {([
            ['Giving', breakdown.givingPct, TYPE_COLOR.giving],
            ['Needs', breakdown.needsPct, TYPE_COLOR.need],
            ['Wants', breakdown.wantsPct, TYPE_COLOR.want],
            ['Savings', breakdown.savingsPct, TYPE_COLOR.savings],
          ] as const).map(([label, p, color]) => (
            <div key={label} className="flex flex-col">
              <span className="text-[20px] font-semibold leading-[1.25] tracking-[-0.015em] text-white tabular-nums">{p}%</span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[4px] shrink-0" style={{ background: color }} />
                <span className="text-[13px] text-secondary">{label}</span>
              </span>
            </div>
          ))}
        </div>
      </section>
      </div>
    </div>
  )
}

/** A ring of parts with even gaps (radius 111, 26 wide), as on the Categories board. */
export function Ring({ parts, total, size = 250 }: { parts: { amount: number; color: string }[]; total: number; size?: number }) {
  const shown = parts.filter((p) => p.amount > 0)
  const c = size / 2
  const r = size * 0.444
  const gapDeg = shown.length > 1 ? 2.6 : 0
  const pt = (deg: number) => [c + r * Math.sin((deg * Math.PI) / 180), c - r * Math.cos((deg * Math.PI) / 180)]
  let at = 0
  return (
    <svg role="img" aria-label={`Spending by category, total ${formatCurrency(total)}`} width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
      {total > 0 && shown.length === 1 && <circle cx={c} cy={c} r={r} fill="none" stroke={shown[0].color} strokeWidth={size * 0.104} />}
      {total > 0 &&
        shown.length > 1 &&
        shown.map((p, i) => {
          const sweep = (p.amount / total) * 360
          const from = at + gapDeg / 2
          const to = at + sweep - gapDeg / 2
          at += sweep
          if (to <= from) return null
          const [x1, y1] = pt(from)
          const [x2, y2] = pt(to)
          return <path key={i} d={`M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`} stroke={p.color} strokeWidth={size * 0.104} fill="none" />
        })}
      {total <= 0 && <circle cx={c} cy={c} r={r} fill="none" stroke={fill('#DDE7E1')} strokeWidth={size * 0.104} />}
    </svg>
  )
}

/** "Necessary spending": how much of the month you said was necessary, and the rest to reflect on. */
export function NecessaryCard({ expenses, categoryMap, onSelect }: { expenses: Expense[]; categoryMap: Map<string, Category>; onSelect: (e: Expense) => void }) {
  const total = (list: Expense[]) => list.reduce((s, e) => s + e.amount, 0)
  const yes = expenses.filter((e) => e.pleasesGod === true)
  const no = expenses.filter((e) => e.pleasesGod === false)
  const answered = total(yes) + total(no)
  const p = pct(total(yes), answered)
  const reflect = [...no].sort((a, b) => b.amount - a.amount).slice(0, 5)
  return (
    <Card gap={12} style={{ background: fill('#E1F0E7') }}>
      <h2 className={H2}>Necessary spending</h2>
      <p className="text-[14px] text-secondary -mt-1">What you said about each expense this month</p>
      <p className="text-[40px] font-semibold leading-[1.05] tracking-[-0.045em] text-white tabular-nums">
        {answered > 0 ? `${p}%` : '—'}
        <span className="text-[15px] font-[450] tracking-[-0.01em] text-secondary ml-2">was necessary</span>
      </p>
      <PieceBar height={28} radius={10} label={`${p} percent necessary`} parts={[{ value: total(yes), color: GREEN }, { value: total(no), color: '#B9432F' }]} />
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[15px] font-medium text-white"><Check size={17} strokeWidth={2.4} /> Necessary</span>
        <span className="text-[15px] font-semibold text-white tabular-nums">{formatCurrency(total(yes))}</span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[15px] font-medium text-danger"><X size={17} strokeWidth={2.4} /> Not necessary</span>
        <span className="text-[15px] font-semibold text-white tabular-nums">{formatCurrency(total(no))}</span>
      </div>
      {reflect.length > 0 && (
        <>
          <p className="text-[14px] font-medium text-secondary">To reflect on</p>
          <div>
            {reflect.map((e) => {
              const c = categoryMap.get(e.categoryId)
              return (
                <button key={e.id} type="button" onClick={() => onSelect(e)} className="w-full flex items-center gap-3 min-h-[56px] text-left">
                  <span className="flex flex-col gap-[1px] flex-1 min-w-0">
                    <span className="text-[15px] font-[550] text-white truncate">{c?.name ?? 'Expense'}</span>
                    <span className="text-[13px] text-secondary truncate">{[format(parseISO(e.date), 'd MMM'), e.notes].filter(Boolean).join(', ')}</span>
                  </span>
                  <span className="text-[15px] font-semibold text-white tabular-nums">{formatCurrency(e.amount)}</span>
                </button>
              )
            })}
          </div>
        </>
      )}
      <p className="text-[13px] text-secondary text-pretty">{`“${VERSES.glory.text}” ${VERSES.glory.ref}`}</p>
    </Card>
  )
}
