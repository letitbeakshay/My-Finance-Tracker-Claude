import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { motion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight, ChartColumn, ChartPie, ChartSpline, Landmark } from 'lucide-react'
import type { Category, Expense, PaymentAccount, PaymentMethod } from '../../types'
import { PAYMENT_METHOD_LABELS } from '../../types'
import { formatCurrency, formatCurrencyCompact } from '../../lib/currency'
import { categoryPath, parentMap, topLevelId } from '../../lib/categoryTree'
import { PAYMENT_METHOD_ICONS } from '../../lib/paymentIcons'
import { CATEGORICAL_DARK, CHART_OTHER_COLOR } from '../../lib/chartPalette'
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
import { CategoryIcon } from '../ui/CategoryIcon'
import { Card } from '../ui/card'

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
  const iconOf = (by: GroupBy, key: string, size = 18) => {
    if (by === 'category') {
      const c = categoryMap.get(key)
      return c ? <CategoryIcon category={c} size={size} /> : null
    }
    if (key.startsWith('a:')) return <Landmark size={size} />
    const I = PAYMENT_METHOD_ICONS[key.slice(2) as PaymentMethod]
    return I ? <I size={size} /> : null
  }

  const title = picked ? nameOf(picked.by, picked.key) : 'All spending'
  const diff = line.now - line.beforeAtSamePoint
  const unitWord = { day: 'day', week: 'week', month: 'month', year: 'year' }[range.unit]

  function pick(by: GroupBy, key: string) {
    setPicked({ by, key })
    setShowAll(false)
  }

  return (
    <Card className="mb-6 !p-0 overflow-hidden">
      <div className="p-5 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-secondary text-[14px]">
              Spent · <span className="text-white font-medium">{title}</span>
            </p>
            <p className="text-white text-[34px] font-semibold tracking-[-0.03em] leading-tight tabular-nums mt-0.5">{formatCurrency(spent)}</p>
            {mode === 'bar' && (
              <p className="text-[13px] text-[var(--chart-2)] font-medium inline-flex items-center gap-1 mt-0.5">
                <ChartColumn size={13} />
                {formatCurrency(Math.round(avg))} avg. per {unitWord}
              </p>
            )}
            {mode === 'line' && period !== 'MAX' && (
              <p className={clsx('text-[13px] font-medium inline-flex items-center gap-0.5 mt-0.5', diff > 0 ? 'text-want' : 'text-positive')}>
                {diff > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                {formatCurrency(Math.abs(Math.round(diff)))} {diff > 0 ? 'more' : 'less'} than {BEFORE_LABEL[period]}
              </p>
            )}
            <p className="text-[13px] text-tertiary">{range.label}</p>
          </div>
          <div role="tablist" aria-label="Chart" className="flex items-center gap-0.5 p-1 rounded-full bg-surface border border-border shrink-0">
            {([
              ['line', ChartSpline, 'Line'],
              ['bar', ChartColumn, 'Bars'],
              ['ring', ChartPie, 'Ring'],
            ] as const).map(([m, Icon, label]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                aria-label={label}
                onClick={() => setMode(m)}
                className={clsx('w-9 h-9 rounded-full flex items-center justify-center transition-colors', mode === m ? 'bg-card text-white shadow-card' : 'text-tertiary')}
              >
                <Icon size={17} />
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          {mode === 'bar' && <Bars bars={bars} avg={avg} />}
          {mode === 'line' && <Line data={line} compare={period !== 'MAX'} />}
          {mode === 'ring' && <Ring rows={rows} spent={spent} label={range.label} title={title} />}
        </div>

        <div role="tablist" aria-label="Time range" className="flex items-center justify-between mt-3">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={period === p}
              onClick={() => setPeriod(p)}
              className={clsx('h-10 min-w-[52px] px-3 rounded-full text-[15px] transition-colors', period === p ? 'bg-surface text-white font-semibold' : 'text-tertiary font-medium')}
            >
              {PERIOD_LABEL[p]}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-border">
        {picked ? (
          <div className="p-5 pt-4">
            <div className="flex items-center gap-3 rounded-2xl bg-surface border border-border p-3.5">
              <span className="w-11 h-11 rounded-full bg-card border border-border flex items-center justify-center text-white shrink-0">{iconOf(picked.by, picked.key, 19)}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-white text-[16px] font-semibold truncate">{title}</span>
                <span className="block text-tertiary text-[13px]">{inside.length} transaction{inside.length === 1 ? '' : 's'}</span>
              </span>
              <button type="button" onClick={() => setPicked(null)} className="h-9 px-4 rounded-full bg-card border border-border text-white text-[14px] font-medium">
                Clear
              </button>
            </div>
            {byDay(inside).map((d) => (
              <div key={d.date} className="mt-5">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-white text-[16px] font-semibold">{d.label}</span>
                  <span className="text-tertiary text-[14px] tabular-nums">−{formatCurrency(d.total)}</span>
                </div>
                {d.items.map((e) => (
                  <TxnRow key={e.id} e={e} categoryMap={categoryMap} sub={e.notes || (e.accountId ? accountMap.get(e.accountId)?.label : PAYMENT_METHOD_LABELS[e.paymentMethod]) || ''} onClick={() => onSelect(e)} />
                ))}
              </div>
            ))}
            {inside.length === 0 && <p className="text-tertiary text-[14px] text-center py-6">Nothing spent here in this time.</p>}
          </div>
        ) : (
          <>
            <div role="tablist" aria-label="Group by" className="flex gap-1 px-4 pt-3 overflow-x-auto">
              {([
                ['category', 'Category'],
                ['account', 'Paid with'],
                ['transaction', 'Transaction'],
              ] as const).map(([g, label]) => (
                <button
                  key={g}
                  type="button"
                  role="tab"
                  aria-selected={group === g}
                  onClick={() => {
                    setGroup(g)
                    setShowAll(false)
                  }}
                  className={clsx('h-10 px-4 rounded-full text-[15px] whitespace-nowrap transition-colors', group === g ? 'bg-surface text-white font-semibold' : 'text-tertiary font-medium')}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="px-5 pb-2">
              {group === 'transaction'
                ? [...inside]
                    .sort((a, b) => b.amount - a.amount)
                    .slice(0, showAll ? undefined : 5)
                    .map((e) => (
                      <TxnRow key={e.id} e={e} categoryMap={categoryMap} sub={`${byDay([e])[0].label.replace(/ \d{4}$/, '')}${e.notes ? ` · ${e.notes}` : ''}`} pct={spent ? Math.round((e.amount / spent) * 100) : 0} onClick={() => onSelect(e)} />
                    ))
                : rows.slice(0, showAll ? undefined : 5).map((r) => (
                    <motion.button
                      key={r.key}
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => pick(group, r.key)}
                      className="w-full flex items-center gap-3.5 py-3 text-left"
                    >
                      <span className="w-11 h-11 rounded-full bg-surface border border-border flex items-center justify-center text-white shrink-0">{iconOf(group, r.key)}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-white text-[16px] font-medium truncate">{nameOf(group, r.key)}</span>
                        <span className="block text-tertiary text-[13px]">{r.count} transaction{r.count === 1 ? '' : 's'}</span>
                      </span>
                      <span className="text-right shrink-0">
                        <span className="block text-white text-[16px] font-medium tabular-nums">−{formatCurrency(r.amount)}</span>
                        <span className="block text-tertiary text-[13px] tabular-nums">{r.pct}%</span>
                      </span>
                    </motion.button>
                  ))}
              {inside.length === 0 && <p className="text-tertiary text-[14px] text-center py-6">Nothing spent in this time.</p>}
              {(group === 'transaction' ? inside.length : rows.length) > 5 && (
                <button type="button" onClick={() => setShowAll((v) => !v)} className="w-full h-12 text-white text-[15px] font-medium">
                  {showAll ? 'See less' : 'See all'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Card>
  )
}

/** One transaction: category icon and name, a short note, the amount (and its share when asked). */
function TxnRow({ e, categoryMap, sub, pct, onClick }: { e: Expense; categoryMap: Map<string, Category>; sub: string; pct?: number; onClick: () => void }) {
  const category = categoryMap.get(e.categoryId)
  return (
      <motion.button type="button" whileTap={{ scale: 0.98 }} onClick={onClick} className="w-full flex items-center gap-3.5 py-3 text-left">
        <span className="w-11 h-11 rounded-full bg-surface border border-border flex items-center justify-center text-white shrink-0">
          {category ? <CategoryIcon category={category} size={18} /> : null}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-white text-[16px] font-medium truncate">{category ? categoryPath(category, categoryMap) : 'Other'}</span>
          <span className="block text-tertiary text-[13px] truncate">{sub}</span>
        </span>
        <span className="text-right shrink-0">
          <span className="block text-white text-[16px] font-medium tabular-nums">−{formatCurrency(e.amount)}</span>
          {pct != null && <span className="block text-tertiary text-[13px] tabular-nums">{pct}%</span>}
        </span>
    </motion.button>
  )
}

/** Bars with a dashed average line, labelled on the right. */
function Bars({ bars, avg }: { bars: ReturnType<typeof buckets>; avg: number }) {
  const max = Math.max(avg, ...bars.map((b) => b.total), 1)
  const top = 14
  const base = H - 24
  const right = 44
  const slot = (W - right) / bars.length
  const bw = Math.min(26, slot * 0.56)
  const y = (v: number) => base - (v / max) * (base - top)
  const every = Math.ceil(bars.length / 8)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Bars, average ${formatCurrency(Math.round(avg))}`}>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1={0} x2={W - right} y1={base - f * (base - top)} y2={base - f * (base - top)} stroke="var(--color-border)" strokeWidth={1} />
      ))}
      <line x1={0} x2={W - right} y1={base} y2={base} stroke="var(--color-border)" strokeWidth={1.2} />
      {bars.map((b, i) => {
        const x = i * slot + (slot - bw) / 2
        const h = Math.max(b.total > 0 ? 3 : 0, base - y(b.total))
        return (
          <g key={i}>
            <motion.rect
              x={x}
              width={bw}
              rx={Math.min(6, bw / 2)}
              initial={{ y: base, height: 0 }}
              animate={{ y: base - h, height: h }}
              transition={{ duration: 0.45, delay: i * 0.025, ease: [0.22, 1, 0.36, 1] }}
              fill={b.future ? 'var(--color-border)' : 'var(--color-white)'}
            >
              <title>{`${b.label}: ${formatCurrency(b.total)}`}</title>
            </motion.rect>
            {i % every === 0 && (
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--color-tertiary)">{b.label}</text>
            )}
          </g>
        )
      })}
      {avg > 0 && (
        <>
          <line x1={0} x2={W - right} y1={y(avg)} y2={y(avg)} stroke="var(--chart-2)" strokeWidth={1.5} strokeDasharray="4 4" />
          <rect x={W - right + 4} y={y(avg) - 10} width={right - 4} height={20} rx={6} fill="var(--color-surface)" />
          <text x={W - right / 2 + 2} y={y(avg) + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--chart-2)">{formatCurrencyCompact(avg).replace(/\.\d+/, '')}</text>
        </>
      )}
    </svg>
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
        <line key={f} x1={0} x2={W} y1={base - f * (base - top)} y2={base - f * (base - top)} stroke="var(--color-border)" strokeWidth={1} />
      ))}
      {compare && <path d={path(data.previous)} fill="none" stroke="var(--color-tertiary)" strokeOpacity={0.55} strokeWidth={1.5} />}
      <motion.path
        d={path(data.current)}
        fill="none"
        stroke="var(--color-white)"
        strokeWidth={2.2}
        strokeLinejoin="round"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      />
      <line x1={0} x2={W} y1={y(lastV)} y2={y(lastV)} stroke="var(--color-tertiary)" strokeOpacity={0.5} strokeDasharray="3 4" />
      <circle cx={x(lastI)} cy={y(lastV)} r={5} fill="var(--color-card)" stroke="var(--color-white)" strokeWidth={2.2} />
      <text x={2} y={H - 6} fontSize={11} fill="var(--color-tertiary)">{data.startLabel}</text>
      <text x={W - 2} y={H - 6} fontSize={11} textAnchor="end" fill="var(--color-tertiary)">{data.endLabel}</text>
    </svg>
  )
}

/** A ring of the largest groups (five, then everything else), with the total in the middle. */
function Ring({ rows, spent, label, title }: { rows: ReturnType<typeof groupRows>; spent: number; label: string; title: string }) {
  const parts = rows.slice(0, 5).map((r, i) => ({ amount: r.amount, color: CATEGORICAL_DARK[i] }))
  const rest = rows.slice(5).reduce((s, r) => s + r.amount, 0)
  if (rest > 0) parts.push({ amount: rest, color: CHART_OTHER_COLOR })
  const size = 210
  const r = 92
  const c = 2 * Math.PI * r
  const gap = parts.length > 1 ? 6 : 0
  let at = 0
  return (
    <div className="flex justify-center">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`${title}: ${formatCurrency(spent)}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface)" strokeWidth={10} />
        {spent > 0 &&
          parts.map((p, i) => {
            const len = (p.amount / spent) * c
            const dash = Math.max(len - gap, 1)
            const el = (
              <motion.circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={p.color}
                strokeWidth={10}
                strokeLinecap="round"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                strokeDashoffset={-at}
                initial={{ strokeDasharray: `0 ${c}` }}
                animate={{ strokeDasharray: `${dash} ${c - dash}` }}
                transition={{ duration: 0.6, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
              />
            )
            at += len
            return el
          })}
        <text x={size / 2} y={size / 2 - 22} textAnchor="middle" fontSize={13} fill="var(--color-secondary)">{title.length > 20 ? `${title.slice(0, 19)}…` : title}</text>
        <text x={size / 2} y={size / 2 + 8} textAnchor="middle" fontSize={26} fontWeight={600} fill="var(--color-white)">{formatCurrencyCompact(spent)}</text>
        <text x={size / 2} y={size / 2 + 30} textAnchor="middle" fontSize={12} fill="var(--color-tertiary)">{label}</text>
      </svg>
    </div>
  )
}
