import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { motion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight, ChartColumn, ChartPie, ChartSpline, Landmark } from 'lucide-react'
import type { Category, Expense, PaymentAccount, PaymentMethod } from '../../types'
import { PAYMENT_METHOD_LABELS } from '../../types'
import { formatCurrency, formatCurrencyCompact } from '../../lib/currency'
import { categoryPath, parentMap, topLevelId } from '../../lib/categoryTree'
import { PAYMENT_METHOD_ICONS } from '../../lib/paymentIcons'
import {
  BEFORE_LABEL,
  PERIODS,
  PERIOD_LABEL,
  average,
  buckets,
  byDay,
  groupRows,
  inRange,
  paidWithKey,
  periodRange,
  runningTotals,
  type GroupBy,
  type Period,
} from '../../lib/explorer'
import { Card as V2Card, GREEN, KindDisc, ListRow, RING_COLORS, RING_OTHER, Seg } from './v2'
import { Ring } from './AnalyticsPages'
import { fill, ink } from '../../lib/tones'

type Mode = 'line' | 'bar' | 'ring'
const W = 340
const H = 190

interface Props {
  /** Your own spending (reimbursable spending already taken out), every month. */
  expenses: Expense[]
  month: Date
  categories: Category[]
  accounts: PaymentAccount[]
  onSelect: (e: Expense) => void
}

/**
 * One place to explore spending: a line, bars or a ring over a week, a month, six months, a year or all
 * time; then by category, by what paid for it, or one transaction at a time. Tap a row to see just that.
 */
export function SpendExplorer({ expenses, month, categories, accounts, onSelect }: Props) {
  const [mode, setMode] = useState<Mode>('bar')
  const [period, setPeriod] = useState<Period>('1M')
  const [group, setGroup] = useState<GroupBy>('category')
  const [picked, setPicked] = useState<{ by: GroupBy; key: string } | null>(null)
  const [showAll, setShowAll] = useState(false)

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts])
  const parents = useMemo(() => parentMap(categories), [categories])

  const filtered = useMemo(() => {
    if (!picked) return expenses
    return expenses.filter((e) => (picked.by === 'category' ? topLevelId(e.categoryId, parents) : paidWithKey(e)) === picked.key)
  }, [expenses, picked, parents])

  const range = useMemo(() => periodRange(period, month, expenses), [period, month, expenses])
  const inside = useMemo(() => inRange(filtered, range), [filtered, range])
  const bars = useMemo(() => buckets(filtered, range), [filtered, range])
  const line = useMemo(() => runningTotals(filtered, range), [filtered, range])
  const spent = inside.reduce((s, e) => s + e.amount, 0)
  const avg = average(bars)

  const rows = useMemo(
    () => groupRows(inside, group === 'account' ? paidWithKey : (e) => topLevelId(e.categoryId, parents)),
    [inside, group, parents],
  )

  const nameOf = (by: GroupBy, key: string) => {
    if (by === 'category') return categoryMap.get(key)?.name ?? 'Other'
    if (key.startsWith('a:')) return accountMap.get(key.slice(2))?.label ?? 'Account'
    return PAYMENT_METHOD_LABELS[key.slice(2) as PaymentMethod] ?? 'Other'
  }
  /** The row's disc: a category in its kind's colours; what paid for it on pale green. */
  const discOf = (by: GroupBy, key: string) => {
    if (by === 'category') return <KindDisc category={categoryMap.get(key)} byId={categoryMap} />
    const I = key.startsWith('a:') ? Landmark : PAYMENT_METHOD_ICONS[key.slice(2) as PaymentMethod]
    return (
      <span className="w-[42px] h-[42px] rounded-full bg-[var(--f-edf3ef,#edf3ef)] text-accent-ink flex items-center justify-center shrink-0">{I ? <I size={19} strokeWidth={1.8} /> : null}</span>
    )
  }

  const title = picked ? nameOf(picked.by, picked.key) : 'All spending'
  const diff = line.now - line.beforeAtSamePoint
  const unitWord = { day: 'day', week: 'week', month: 'month', year: 'year' }[range.unit]

  function pick(by: GroupBy, key: string) {
    setPicked({ by, key })
    setShowAll(false)
  }

  const avgLabel = `${formatCurrency(Math.round(avg))} average a ${unitWord}`
  const listRows = group === 'transaction' ? [...inside].sort((a, b) => b.amount - a.amount) : rows
  const listCount = listRows.length

  return (
    <div className="fp-cols">
      <V2Card gap={12}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[14px] text-secondary truncate">{title}</span>
            <span className="text-[34px] font-semibold leading-[1.05] tracking-[-0.045em] text-white tabular-nums">{formatCurrency(spent)}</span>
          </div>
          <div role="tablist" aria-label="Chart" className="flex gap-[2px] p-1 rounded-[26px] bg-[var(--f-edf3ef,#edf3ef)] shrink-0">
            {([
              ['line', ChartSpline, 'Line chart'],
              ['bar', ChartColumn, 'Bar chart'],
              ['ring', ChartPie, 'Ring chart'],
            ] as const).map(([m, Icon, label]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                aria-label={label}
                onClick={() => setMode(m)}
                className="w-11 h-11 rounded-full flex items-center justify-center transition-colors duration-[var(--duration-fast)]"
                style={{ background: mode === m ? GREEN : fill('#fff'), color: mode === m ? '#fff' : ink('#5B655F') }}
              >
                <Icon size={19} strokeWidth={1.8} />
              </button>
            ))}
          </div>
        </div>
        {mode === 'bar' && <p className="text-[14px] font-medium text-white">{avgLabel}</p>}
        {mode === 'line' && period !== 'MAX' && (
          <p className={clsx('text-[14px] font-medium inline-flex items-center gap-0.5', diff > 0 ? 'text-[var(--i-9a5018,#9a5018)]' : 'text-accent-ink')}>
            {diff > 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
            {formatCurrency(Math.abs(Math.round(diff)))} {diff > 0 ? 'more' : 'less'} than {BEFORE_LABEL[period]}
          </p>
        )}
        {mode === 'ring' && <p className="text-[14px] font-medium text-white">{range.label}</p>}

        <div>
          {mode === 'bar' && <Bars bars={bars} />}
          {mode === 'line' && <Line data={line} compare={period !== 'MAX'} />}
          {mode === 'ring' && <ExploreRing rows={rows} spent={spent} />}
        </div>

        <Seg label="Time range" track="mint" value={period} onChange={setPeriod} options={PERIODS.map((p) => [p, PERIOD_LABEL[p]] as const)} />
      </V2Card>

      {picked ? (
        <section className="flex flex-col gap-3 fp-wide-card">
          <div className="flex items-center gap-3 rounded-[22px] bg-card p-3.5 shadow-[0_1px_3px_rgba(31,45,39,0.05)]">
            <span className="shrink-0">{discOf(picked.by, picked.key)}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-[16px] font-semibold text-white truncate">{title}</span>
              <span className="block text-[13px] text-secondary">{inside.length} transaction{inside.length === 1 ? '' : 's'}</span>
            </span>
            <button type="button" onClick={() => setPicked(null)} className="h-11 px-4 rounded-full bg-[var(--f-edf3ef,#edf3ef)] text-white text-[14px] font-semibold">
              Clear
            </button>
          </div>
          {byDay(inside).map((d) => (
            <div key={d.date}>
              <div className="flex items-center justify-between mt-2 mb-0.5">
                <span className="text-[15px] font-semibold text-white">{d.label}</span>
                <span className="text-[14px] text-secondary tabular-nums">−{formatCurrency(d.total)}</span>
              </div>
              {d.items.map((e) => (
                <TxnRow key={e.id} e={e} categoryMap={categoryMap} sub={e.notes || (e.accountId ? accountMap.get(e.accountId)?.label : PAYMENT_METHOD_LABELS[e.paymentMethod]) || ''} onClick={() => onSelect(e)} />
              ))}
            </div>
          ))}
          {inside.length === 0 && <p className="text-[14px] text-secondary text-center py-6">Nothing spent here in this time.</p>}
        </section>
      ) : (
        <section className="flex flex-col gap-3 fp-wide-card">
          <Seg
            label="Group by"
            value={group}
            className="lg:!bg-[var(--f-edf3ef,#edf3ef)]"
            onChange={(g) => {
              setGroup(g)
              setShowAll(false)
            }}
            options={[
              ['category', 'Category'],
              ['account', 'Paid with'],
              ['transaction', 'Transaction'],
            ]}
          />
          <div>
            {group === 'transaction'
              ? (listRows as Expense[]).slice(0, showAll ? undefined : 5).map((e) => (
                  <TxnRow key={e.id} e={e} categoryMap={categoryMap} sub={`${byDay([e])[0].label.replace(/ \d{4}$/, '')}${e.notes ? `, ${e.notes}` : ''}`} pct={spent ? Math.round((e.amount / spent) * 100) : 0} onClick={() => onSelect(e)} />
                ))
              : rows.slice(0, showAll ? undefined : 5).map((r) => (
                  <ListRow key={r.key} icon={discOf(group, r.key)} name={nameOf(group, r.key)} sub={`${r.count} transaction${r.count === 1 ? '' : 's'}`} amount={`−${formatCurrency(r.amount)}`} amountSub={`${r.pct}%`} onClick={() => pick(group, r.key)} />
                ))}
            {inside.length === 0 && <p className="text-[14px] text-secondary text-center py-6">Nothing spent in this time.</p>}
          </div>
          {listCount > 5 && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="h-14 rounded-[28px] bg-card text-white text-[17px] font-semibold tracking-[-0.01em] active:scale-[0.98] transition-transform">
              {showAll ? 'See less' : 'See all'}
            </button>
          )}
        </section>
      )}
    </div>
  )
}

/** One transaction: its category on a disc, a short note, the amount (and its share when asked). */
function TxnRow({ e, categoryMap, sub, pct, onClick }: { e: Expense; categoryMap: Map<string, Category>; sub: string; pct?: number; onClick: () => void }) {
  const category = categoryMap.get(e.categoryId)
  return (
    <ListRow
      icon={<KindDisc category={category} byId={categoryMap} />}
      name={category ? categoryPath(category, categoryMap) : 'Other'}
      sub={sub}
      amount={`−${formatCurrency(e.amount)}`}
      amountSub={pct != null ? `${pct}%` : undefined}
      onClick={onClick}
    />
  )
}

/** Bars as on the Explore board: the largest (or the tapped one) in green with its amount above. */
function Bars({ bars }: { bars: ReturnType<typeof buckets> }) {
  const max = Math.max(...bars.map((b) => b.total), 1)
  const top = bars.reduce((k, b, i) => (b.total > bars[k].total ? i : k), 0)
  const [tapped, setTapped] = useState<number | null>(null)
  const sel = tapped !== null && tapped < bars.length ? tapped : top
  const every = Math.ceil(bars.length / 7)
  return (
    <div className="grid items-end min-h-[200px]" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
      {bars.map((b, i) => {
        const on = i === sel && b.total > 0
        return (
          <button key={i} type="button" onClick={() => setTapped(i)} aria-pressed={on} aria-label={`${b.label}: ${formatCurrency(b.total)}`} className="flex flex-col items-center justify-end gap-2 h-[200px] min-w-0">
            <span className={clsx('text-[12px] font-semibold text-white whitespace-nowrap', !on && 'invisible')}>{formatCurrencyCompact(b.total).replace(/\.\d+/, '')}</span>
            <motion.span
              className="block rounded-[10px]"
              style={{ width: 'min(30px, 70%)', background: on ? GREEN : b.future ? fill('#EEF2EF') : fill('#CBDED3') }}
              initial={{ height: 6 }}
              animate={{ height: Math.max(6, Math.round((b.total / max) * 150)) }}
              transition={{ duration: 0.4, delay: i * 0.02, ease: [0.22, 1, 0.36, 1] }}
            />
            <span className={clsx('text-[12px] whitespace-nowrap', on ? 'font-semibold text-white' : 'text-secondary', i % every !== 0 && !on && 'invisible')}>{b.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** The running total, with the stretch before it as a faint line for comparison. */
function Line({ data, compare }: { data: ReturnType<typeof runningTotals>; compare: boolean }) {
  const n = data.current.length
  const max = Math.max(...data.previous.map((v) => (compare ? v : 0)), ...data.current.map((v) => v ?? 0), 1)
  const top = 12
  const base = H - 24
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * W)
  const y = (v: number) => base - (v / max) * (base - top)
  const path = (vals: (number | null)[]) =>
    vals.reduce<string>((d, v, i) => (v === null ? d : d + `${d ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`), '')
  const lastI = data.current.reduce<number>((k, v, i) => (v !== null ? i : k), 0)
  const lastV = data.current[lastI] ?? 0
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Running total ${formatCurrency(lastV)}`}>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1={0} x2={W} y1={base - f * (base - top)} y2={base - f * (base - top)} stroke={fill('#EDF0EC')} strokeWidth={1} />
      ))}
      {compare && <path d={path(data.previous)} fill="none" stroke={fill('#C5D1CA')} strokeWidth={1.5} />}
      <motion.path
        d={path(data.current)}
        fill="none"
        stroke={GREEN}
        strokeWidth={2.4}
        strokeLinejoin="round"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      />
      <line x1={0} x2={W} y1={y(lastV)} y2={y(lastV)} stroke={fill('#C5D1CA')} strokeDasharray="3 4" />
      <circle cx={x(lastI)} cy={y(lastV)} r={5} fill={fill('#fff')} stroke={GREEN} strokeWidth={2.4} />
      <text x={2} y={H - 6} fontSize={11} fill={fill('#5B655F')}>{data.startLabel}</text>
      <text x={W - 2} y={H - 6} fontSize={11} textAnchor="end" fill={fill('#5B655F')}>{data.endLabel}</text>
    </svg>
  )
}

/** The groups as a ring with even gaps (five largest, then the rest), the total in the middle. */
function ExploreRing({ rows, spent }: { rows: ReturnType<typeof groupRows>; spent: number }) {
  const parts = rows.slice(0, 5).map((r, i) => ({ amount: r.amount, color: RING_COLORS[i] }))
  const rest = rows.slice(5).reduce((s, r) => s + r.amount, 0)
  if (rest > 0) parts.push({ amount: rest, color: RING_OTHER })
  return (
    <div className="relative mx-auto w-[210px] h-[210px]">
      <Ring parts={parts} total={spent} size={210} />
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[24px] font-semibold tracking-[-0.04em] text-white tabular-nums">{formatCurrencyCompact(spent)}</span>
        <span className="text-[13px] text-secondary">Total spent</span>
      </div>
    </div>
  )
}
