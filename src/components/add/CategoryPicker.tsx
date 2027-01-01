import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { EmojiIcon } from '../ui/EmojiIcon'
import { Reorder } from 'framer-motion'
import clsx from 'clsx'
import { ChevronDown, ChevronRight, GripVertical, Plus, Search, X } from 'lucide-react'
import type { Category } from '../../types'
import { Chip } from '../ui/Chip'
import { NewCategorySheet } from '../settings/NewCategorySheet'
import { categoryRepo } from '../../db/repository'
import type { BudgetLine } from '../../lib/budgets'
import { CategoryIcon } from '../ui/CategoryIcon'
import { KIND_COLOR, categoryKind } from '../../lib/kinds'
import { buildTree, categoryPath } from '../../lib/categoryTree'
import { formatCurrency } from '../../lib/currency'
import { fill as tint, ink } from '../../lib/tones'

interface CategoryPickerProps {
  categories: Category[]
  value: string | null
  /** `created` is passed when the category was made just now, before the lists have caught up. */
  onChange: (categoryId: string, created?: Category) => void
  /** `cards` is the step-by-step screen: top-level cards that open to show what is below them. */
  variant?: 'chips' | 'cards'
  /** This month's budget progress by category id (cards variant). */
  budgetLines?: Map<string, BudgetLine>
  /** The amount being added, so each budget can show what it would look like afterwards. */
  amount?: number
}

export function CategoryPicker({
  categories: saved,
  value,
  onChange,
  variant = 'chips',
  budgetLines,
  amount = 0,
}: CategoryPickerProps) {
  // Ones made here show at once, without waiting for the saved list to catch up.
  const [made, setMade] = useState<Category[]>([])
  const categories = useMemo(() => [...saved, ...made.filter((c) => !saved.some((s) => s.id === c.id))], [saved, made])
  const [creating, setCreating] = useState(false)
  /** The group a new sub-category goes into; undefined for "New category". */
  const [under, setUnder] = useState<Category | undefined>()
  const [reordering, setReordering] = useState(false)
  const [query, setQuery] = useState('')
  const tree = useMemo(() => buildTree(categories), [categories])
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const [order, setOrder] = useState(tree.map((n) => n.category))
  // The top-level category that is open: the one holding the chosen sub-category, until you tap another.
  const [openId, setOpenId] = useState<string | null>(null)
  const selectedParentId = value ? byId.get(value)?.parentId ?? null : null
  const effectiveOpen = openId ?? selectedParentId

  useEffect(() => {
    if (!reordering) setOrder(tree.map((n) => n.category))
  }, [tree, reordering])

  // Search: every word you type must appear in a category's name (or its parent's). Best matches first.
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const searching = tokens.length > 0
  const visible = useMemo(() => {
    const hit = (text: string) => tokens.every((t) => text.toLowerCase().includes(t))
    if (!searching) return tree.map((n, order) => ({ ...n, shown: n.children, parentHit: true, rank: 0, order }))
    return tree
      .flatMap((n, order) => {
        const parentHit = hit(n.category.name)
        const kids = n.children.filter((c) => hit(`${c.name} ${n.category.name}`))
        if (!parentHit && kids.length === 0) return []
        const startsWith = n.category.name.toLowerCase().startsWith(tokens[0])
        return [{ ...n, shown: parentHit ? n.children : kids, parentHit, rank: parentHit ? (startsWith ? 0 : 1) : 2, order }]
      })
      .sort((a, b) => a.rank - b.rank || a.order - b.order)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree, query])

  function add(group?: Category) {
    setUnder(group)
    setCreating(true)
  }

  async function handleDone() {
    setReordering(false)
    await categoryRepo.reorder(order.map((c) => c.id))
  }

  const header = (
    <div className="flex items-center justify-between gap-3 min-h-11 mb-2.5">
      <h2 className="text-[19px] font-semibold text-white leading-tight tracking-[-0.015em]">
        {variant === 'cards' ? 'Where did it go?' : 'Category'}
      </h2>
      <button
        type="button"
        onClick={() => (reordering ? handleDone() : setReordering(true))}
        className="h-11 flex items-center gap-0.5 text-secondary text-[14px] font-medium"
      >
        {reordering ? 'Done' : 'Edit order'} <ChevronRight size={16} />
      </button>
    </div>
  )

  const sheet = (
    <NewCategorySheet
      open={creating}
      defaultName={under ? '' : query.trim()}
      parents={tree.map((n) => n.category)}
      under={under}
      onClose={() => setCreating(false)}
      onCreated={(category) => {
        setCreating(false)
        setQuery('')
        setMade((m) => [...m, category])
        setOpenId(category.parentId ?? null)
        onChange(category.id, category)
      }}
    />
  )

  const search = (
    <label className="flex items-center gap-2.5 h-[50px] px-[18px] rounded-[25px] bg-card mb-3 focus-within:shadow-[inset_0_0_0_2px_#317352]">
      <Search size={18} className="text-secondary shrink-0" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search categories"
        aria-label="Search categories"
        autoComplete="off"
        autoCorrect="off"
        enterKeyHint="search"
        disabled={reordering}
        className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[15px] text-white placeholder:text-tertiary [&::-webkit-search-cancel-button]:hidden"
      />
      {query && (
        <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="-mr-2 w-9 h-9 rounded-full flex items-center justify-center text-tertiary">
          <X size={16} />
        </button>
      )}
    </label>
  )

  if (reordering) {
    return (
      <>
        {header}
        {variant === 'cards' && search}
        <Reorder.Group axis="y" values={order} onReorder={setOrder} className="flex flex-col bg-card rounded-[22px] py-1.5 shadow-[0_1px_3px_rgba(31,45,39,0.05)]">
          {order.map((c) => (
            <Reorder.Item
              key={c.id}
              value={c}
              className="px-[18px] h-[50px] flex items-center gap-3 text-[16px] font-medium bg-card text-white rounded-2xl cursor-grab active:cursor-grabbing"
              whileDrag={{ scale: 1.02, zIndex: 10, boxShadow: '0 6px 18px rgba(31,45,39,0.12)' }}
            >
              <CategoryIcon category={c} size={20} className="text-white shrink-0" />
              <span className="flex-1 min-w-0 truncate">{c.name}</span>
              <GripVertical size={18} className="text-secondary shrink-0" />
            </Reorder.Item>
          ))}
        </Reorder.Group>
        {sheet}
      </>
    )
  }

  if (variant === 'chips') {
    // Edit form: every category on one screen, sub-categories labelled with their parent.
    const flat = tree.flatMap((n) => (n.children.length ? [...(value === n.category.id ? [n.category] : []), ...n.children] : [n.category]))
    return (
      <>
        {header}
        <div className="flex flex-wrap gap-2">
          {flat.map((c) => (
            <Chip key={c.id} selected={value === c.id} onClick={() => onChange(c.id)} className="h-10 px-3.5 text-[14px]">
              <EmojiIcon emoji={c.icon} size={16} />
              <span>{categoryPath(c, byId)}</span>
            </Chip>
          ))}
          <Chip onClick={() => add()} className="h-10 px-3.5 text-[14px]">
            <span>＋</span>
            <span>New</span>
          </Chip>
        </div>
        {sheet}
      </>
    )
  }

  return (
    <>
      {header}
      {search}

      {searching && visible.length === 0 && (
        <div className="rounded-[22px] border-[1.5px] border-dashed border-[var(--f-c9d3cd,#c9d3cd)] px-4 py-6 text-center">
          <p className="text-secondary text-[14px] mb-3">No category matches “{query.trim()}”.</p>
          <button type="button" onClick={() => add()} className="h-11 px-5 rounded-[22px] fp-action text-[14px] font-semibold">
            Create “{query.trim()}”
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {visible.map(({ category, children, shown, parentHit }) => {
          const line = budgetLines?.get(category.id)
          const hasChildren = children.length > 0
          const isOpen = searching ? hasChildren : effectiveOpen === category.id
          const chosenChild = children.find((c) => c.id === value)
          const selected = value === category.id || !!chosenChild
          // A group with nothing inside it yet still offers to add the first sub-category, once you pick it.
          const canAddFirst = !hasChildren && !searching && value === category.id
          const kind = KIND_COLOR[categoryKind(category, byId)]
          return (
            <div
              key={category.id}
              className={clsx(
                'rounded-[22px] transition-colors duration-200',
                selected ? 'bg-primary text-[#fff]' : 'bg-card text-white shadow-[0_1px_3px_rgba(31,45,39,0.05)]',
              )}
            >
              <button
                type="button"
                onClick={() => {
                  if (!hasChildren) {
                    onChange(category.id)
                    setQuery('')
                  } else if (!searching) setOpenId(isOpen ? '' : category.id)
                }}
                aria-expanded={hasChildren ? isOpen : undefined}
                aria-pressed={!hasChildren ? selected : undefined}
                className="w-full text-left px-[18px] py-3.5"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="w-[42px] h-[42px] rounded-full flex items-center justify-center shrink-0"
                    style={selected ? { background: '#24573F', color: '#fff' } : { background: kind.tint, color: kind.ink }}
                  >
                    <CategoryIcon category={category} size={20} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold text-[16px] leading-snug [overflow-wrap:break-word]">{category.name}</span>
                    {chosenChild && <span className="block text-[13px] text-[#E6F2EB] truncate">{chosenChild.name}</span>}
                  </span>
                  {line && <LeftLabel line={line} selected={selected} />}
                  {hasChildren && (
                    <ChevronDown size={18} className={clsx('shrink-0 transition-transform duration-[250ms]', isOpen && '-scale-y-100', selected ? 'text-[#fff]' : 'text-secondary')} />
                  )}
                </div>
                {line && <CardBar line={line} amount={amount} selected={selected} />}
              </button>

              {canAddFirst && (
                <div className="px-[18px] pb-4 -mt-1">
                  <AddKindChip dark group={category.name} onClick={() => add(category)} />
                </div>
              )}

              {hasChildren && isOpen && (
                <div className="px-[18px] pb-4 -mt-1">
                  <p className={clsx('text-[14px] font-medium mb-2.5', selected ? 'text-[#E6F2EB]' : 'text-secondary')}>What kind?</p>
                  <div className="flex flex-wrap gap-2">
                    {shown.map((c) => (
                      <KindChip
                        key={c.id}
                        on={value === c.id}
                        dark={selected}
                        onClick={() => {
                          onChange(c.id)
                          setQuery('')
                        }}
                      >
                        <CategoryIcon category={c} size={17} />
                        <span>{c.name}</span>
                      </KindChip>
                    ))}
                    {parentHit && (
                      <KindChip
                        on={value === category.id}
                        dark={selected}
                        onClick={() => {
                          onChange(category.id)
                          setQuery('')
                        }}
                      >
                        <span>General</span>
                      </KindChip>
                    )}
                    <AddKindChip dark={selected} group={category.name} onClick={() => add(category)} />
                  </div>
                </div>
              )}
            </div>
          )
        })}

        {!searching && (
          <button
            type="button"
            onClick={() => add()}
            className="h-14 rounded-[22px] border-[1.5px] border-dashed border-[var(--f-c9d3cd,#c9d3cd)] flex items-center justify-center gap-2 text-[15px] font-semibold text-white"
          >
            <Plus size={18} /> New category
          </button>
        )}
      </div>
      {sheet}
    </>
  )
}

/** A sub-category choice: pale green pill; on a chosen (green) card the pills are darker and the chosen one white. */
function KindChip({ on, dark, onClick, children }: { on: boolean; dark: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={clsx(
        'inline-flex items-center gap-[7px] h-11 px-[15px] rounded-[22px] text-[14px] font-medium whitespace-nowrap transition-colors active:scale-[0.97]',
        on ? 'bg-card text-white' : dark ? 'bg-[#24573F] text-[#fff]' : 'bg-[var(--f-edf3ef,#edf3ef)] text-white',
      )}
    >
      {children}
    </button>
  )
}

/** The dashed pill after the choices: makes a new sub-category without leaving the expense. */
function AddKindChip({ dark, group, onClick }: { dark: boolean; group: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Add sub-category to ${group}`}
      className={clsx(
        'inline-flex items-center gap-[7px] h-11 px-[15px] rounded-[22px] border-[1.5px] border-dashed text-[14px] font-medium whitespace-nowrap transition-transform active:scale-[0.97]',
        dark ? 'border-[#A9CDB9] text-[#fff]' : 'border-[var(--f-aebbb3,#aebbb3)] text-white',
      )}
    >
      <Plus size={17} /> Add sub-category
    </button>
  )
}

const OVER = ink('#B9432F')
const CLOSE = '#D09A3E'

/** "₹180 left" or "₹6,200 over" beside the name, coloured by how close the limit is. */
function LeftLabel({ line, selected }: { line: BudgetLine; selected: boolean }) {
  const over = line.remaining < 0
  const color = selected ? (over ? '#FFD2C8' : '#FDE6BC') : over ? OVER : line.status === 'warning' ? ink('#8A5A14') : 'var(--color-white)'
  return (
    <span className="text-[14px] font-semibold whitespace-nowrap shrink-0" style={{ color }}>
      {over ? `${formatCurrency(-line.remaining)} over` : `${formatCurrency(line.remaining)} left`}
    </span>
  )
}

/** The two-piece bar under a category with a limit: used, then what is left; and what this expense leaves. */
function CardBar({ line, amount, selected }: { line: BudgetLine; amount: number; selected: boolean }) {
  const used = Math.min(100, line.limit > 0 ? (line.spent / line.limit) * 100 : 100)
  const after = line.remaining - amount
  const fill = selected ? '#fff' : line.remaining < 0 ? OVER : line.status === 'warning' ? CLOSE : tint('#317352')
  const track = selected ? '#5E9A7C' : tint('#DCE5E0')
  return (
    <div className="mt-3">
      <div role="img" aria-label={`${Math.round(used)} percent of the limit used`} className="flex gap-[3px] h-2 my-[5px]">
        <span className="rounded-full min-w-2" style={{ width: `${used}%`, background: fill }} />
        {used < 100 && <span className="flex-1 min-w-0 rounded-full" style={{ background: track }} />}
      </div>
      <div className={clsx('flex items-center justify-between gap-3 text-[13px] tabular-nums', selected ? 'text-[#E6F2EB]' : 'text-secondary')}>
        <span>
          {formatCurrency(line.spent)} of {formatCurrency(line.limit)}
        </span>
        <span className="text-right">{after >= 0 ? `${formatCurrency(after)} left after this` : `${formatCurrency(-after)} over after this`}</span>
      </div>
    </div>
  )
}
