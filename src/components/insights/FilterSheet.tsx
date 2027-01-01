import type { ReactNode } from 'react'
import { BottomSheet } from '../ui/BottomSheet'
import { CategoryIcon } from '../ui/CategoryIcon'
import type { Category, ExpenseType, PaymentMethod } from '../../types'
import { EXPENSE_TYPE_LABELS, PAYMENT_METHOD_LABELS } from '../../types'
import { PAYMENT_METHODS, PAYMENT_METHOD_ICONS } from '../../lib/paymentIcons'
import { GREEN } from './v2'
import { fill, ink } from '../../lib/tones'

export interface Filters {
  categoryId: string | null
  type: ExpenseType | null
  paymentMethod: PaymentMethod | null
}

interface FilterSheetProps {
  open: boolean
  onClose: () => void
  categories: Category[]
  filters: Filters
  onChange: (filters: Filters) => void
}

const TYPES: ExpenseType[] = ['giving', 'need', 'want', 'savings']

/** Filters for Analytics search (the AnFilters board): type, how it was paid, category. */
export function FilterSheet({ open, onClose, categories, filters, onChange }: FilterSheetProps) {
  function toggle<K extends keyof Filters>(key: K, value: Filters[K]) {
    onChange({ ...filters, [key]: filters[key] === value ? null : value })
  }
  const any = Object.values(filters).some(Boolean)

  return (
    <BottomSheet open={open} onClose={onClose} label="Filters">
      <div className="flex flex-col gap-[22px]">
        <h2 className="text-[22px] font-semibold leading-[1.25] tracking-[-0.015em] text-white">Filters</h2>
        <Group title="Type">
          {TYPES.map((t) => (
            <FilterChip key={t} on={filters.type === t} onClick={() => toggle('type', t)}>
              {EXPENSE_TYPE_LABELS[t]}
            </FilterChip>
          ))}
        </Group>
        <Group title="Payment method">
          {PAYMENT_METHODS.map((m) => {
            const I = PAYMENT_METHOD_ICONS[m]
            return (
              <FilterChip key={m} on={filters.paymentMethod === m} onClick={() => toggle('paymentMethod', m)}>
                <I size={17} strokeWidth={1.8} />
                {PAYMENT_METHOD_LABELS[m]}
              </FilterChip>
            )
          })}
        </Group>
        <Group title="Category">
          {categories
            .filter((c) => !c.archived)
            .map((c) => (
              <FilterChip key={c.id} on={filters.categoryId === c.id} onClick={() => toggle('categoryId', c.id)}>
                <CategoryIcon category={c} size={17} />
                {c.name}
              </FilterChip>
            ))}
        </Group>
        <div className="flex gap-2.5 pt-1">
          <button type="button" disabled={!any} onClick={() => onChange({ categoryId: null, type: null, paymentMethod: null })} className="h-14 px-6 rounded-[28px] bg-card text-white text-[17px] font-semibold disabled:text-[var(--i-7e8a83,#7e8a83)]">
            Clear
          </button>
          <button type="button" onClick={onClose} className="flex-1 h-14 rounded-[28px] text-[#fff] text-[17px] font-semibold" style={{ background: GREEN }}>
            Show results
          </button>
        </div>
      </div>
    </BottomSheet>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[14px] font-medium text-secondary">{title}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="inline-flex items-center gap-[7px] h-11 px-[15px] rounded-[22px] text-[14px] whitespace-nowrap active:scale-[0.97] transition-transform"
      style={on ? { background: GREEN, color: '#fff', fontWeight: 600 } : { background: fill('#fff'), color: ink('#1F2D27'), fontWeight: 500 }}
    >
      {children}
    </button>
  )
}
