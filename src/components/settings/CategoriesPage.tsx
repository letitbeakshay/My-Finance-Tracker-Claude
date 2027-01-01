import { useState } from 'react'
import { Reorder, useDragControls } from 'framer-motion'
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { PageHeader } from '../ui/PageHeader'
import { BottomSheet } from '../ui/BottomSheet'
import { Button } from '../ui/button'
import { CategoryIcon } from '../ui/CategoryIcon'
import { NewCategorySheet } from './NewCategorySheet'
import { useAllCategories } from '../../hooks/useLiveData'
import { categoryRepo } from '../../db/repository'
import { buildTree, type CategoryNode } from '../../lib/categoryTree'
import type { Category } from '../../types'

/** Savings and the catch-all "Other" group hold the app together, so they can be renamed but not deleted. */
function isProtectedGroup(c: Category) {
  return !c.parentId && (c.defaultType === 'savings' || /^other/i.test(c.name.trim()))
}

/** `list` in the order of `ids`, with anything not in `ids` (just added) at the end. */
function arrange<X>(list: X[], ids: string[] | null | undefined, id: (x: X) => string): X[] {
  if (!ids) return list
  const byId = new Map(list.map((x) => [id(x), x]))
  return [...ids.flatMap((k) => (byId.has(k) ? [byId.get(k) as X] : [])), ...list.filter((x) => !ids.includes(id(x)))]
}

const ICON_BTN = 'w-9 min-[22.5em]:w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-transform duration-[var(--duration-quick)] ease-smooth-out active:scale-95'

/** The V2 Categories page: one white card per group, drag to reorder, edit, delete, and open to see what is inside. */
export function CategoriesPage({ onBack, hidden }: { onBack: () => void; hidden?: boolean }) {
  const categories = useAllCategories()
  const tree = buildTree((categories ?? []).filter((c) => !c.archived))
  // Drag order by id, kept until the saved list catches up, so a card never jumps back after you drop it.
  const [groupIds, setGroupIds] = useState<string[] | null>(null)
  const [childIds, setChildIds] = useState<Record<string, string[]>>({})
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [creating, setCreating] = useState(false)
  /** The group a new sub-category goes into; undefined when adding from the + at the top. */
  const [under, setUnder] = useState<Category | undefined>()
  const [editing, setEditing] = useState<Category | null>(null)
  const [removing, setRemoving] = useState<{ category: Category; children: Category[] } | null>(null)
  const [busy, setBusy] = useState(false)

  const order: CategoryNode[] = arrange(tree, groupIds, (n) => n.category.id).map((n) => ({
    ...n,
    children: arrange(n.children, childIds[n.category.id], (c) => c.id),
  }))
  const parents = order.map((n) => n.category)

  function toggle(id: string) {
    setOpen((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function add(group?: Category) {
    setUnder(group)
    setCreating(true)
  }

  const saveGroupOrder = () => categoryRepo.reorder(order.map((n) => n.category.id)).catch(() => undefined)
  const saveChildOrder = (parentId: string) => {
    const node = order.find((n) => n.category.id === parentId)
    if (node) categoryRepo.reorder(node.children.map((c) => c.id)).catch(() => undefined)
  }

  async function confirmRemove() {
    if (!removing) return
    setBusy(true)
    try {
      // Anything already used by an expense is hidden rather than erased, so past records keep their category.
      for (const child of removing.children) await categoryRepo.remove(child.id)
      await categoryRepo.remove(removing.category.id)
      setRemoving(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="px-5 pt-3 pb-32 md:pb-12 w-full max-w-[560px] lg:max-w-[760px] mx-auto">
      <PageHeader
        title="Categories"
        onBack={onBack}
        hidden={hidden}
        className="mb-2.5"
        right={
          <button type="button" onClick={() => add()} aria-label="Add category" className={`${ICON_BTN} bg-primary text-onfill`}>
            <Plus size={20} strokeWidth={2} />
          </button>
        }
      />

      <Reorder.Group axis="y" values={order.map((n) => n.category.id)} onReorder={setGroupIds} className="flex flex-col gap-2.5">
        {order.map((node) => (
          <GroupCard
            key={node.category.id}
            node={node}
            open={open.has(node.category.id)}
            onToggle={() => toggle(node.category.id)}
            onDragEnd={saveGroupOrder}
            onAdd={() => add(node.category)}
            onEdit={setEditing}
            onDelete={(c, children) => setRemoving({ category: c, children })}
            onChildReorder={(ids) => setChildIds((m) => ({ ...m, [node.category.id]: ids }))}
            onChildDragEnd={() => saveChildOrder(node.category.id)}
          />
        ))}
      </Reorder.Group>

      {order.length === 0 && categories && (
        <p className="text-secondary text-[15px] text-center mt-10">No categories yet. Tap + to add one.</p>
      )}

      <NewCategorySheet
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(c) => {
          setCreating(false)
          // Show the new one: open the group it went into.
          if (c.parentId) setOpen((s) => new Set(s).add(c.parentId as string))
        }}
        parents={parents}
        under={under}
      />
      <NewCategorySheet
        key={editing?.id ?? 'none'}
        open={!!editing}
        onClose={() => setEditing(null)}
        onCreated={() => setEditing(null)}
        initial={editing ?? undefined}
        parents={editing && (editing.parentId || !order.find((n) => n.category.id === editing.id)?.children.length) ? parents : undefined}
      />

      <BottomSheet open={!!removing} onClose={() => setRemoving(null)} label="Delete category">
        {removing && (
          <>
            <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em] mb-2">Delete {removing.category.name}?</h2>
            <p className="text-secondary text-[15px] leading-relaxed mb-5">
              {removing.children.length > 0
                ? `Its ${removing.children.length} sub-categor${removing.children.length === 1 ? 'y goes' : 'ies go'} with it. `
                : ''}
              Expenses you already saved keep their category; it just stops showing in the list.
            </p>
            <div className="flex gap-3">
              <Button variant="secondary" onClick={() => setRemoving(null)}>Cancel</Button>
              <Button onClick={confirmRemove} disabled={busy} className="bg-danger-fill! text-onfill!">Delete</Button>
            </div>
          </>
        )}
      </BottomSheet>
    </div>
  )
}

interface GroupCardProps {
  node: CategoryNode
  open: boolean
  onToggle: () => void
  onDragEnd: () => void
  onAdd: () => void
  onEdit: (c: Category) => void
  onDelete: (c: Category, children: Category[]) => void
  onChildReorder: (ids: string[]) => void
  onChildDragEnd: () => void
}

function GroupCard({ node, open, onToggle, onDragEnd, onAdd, onEdit, onDelete, onChildReorder, onChildDragEnd }: GroupCardProps) {
  const controls = useDragControls()
  const { category, children } = node
  const panelId = `cat-panel-${category.id}`
  return (
    <Reorder.Item
      value={category.id}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDragEnd}
      whileDrag={{ scale: 1.02, boxShadow: '0 12px 28px rgba(31,45,39,0.14)', zIndex: 10 }}
      className="t-acc relative bg-card rounded-[22px] pt-1 pb-1 pl-1.5 pr-2 shadow-[0_1px_3px_rgba(31,45,39,0.05)]"
      data-open={String(open)}
    >
      <div className="flex items-center gap-1 min-h-12">
        <button
          type="button"
          aria-label={`Drag ${category.name} to reorder`}
          onPointerDown={(e) => controls.start(e)}
          className="w-7 min-[22.5em]:w-8 h-11 rounded-xl flex items-center justify-center text-[var(--i-7a847e,#7a847e)] shrink-0 cursor-grab active:cursor-grabbing touch-none"
        >
          <GripVertical size={18} strokeWidth={1.8} />
        </button>
        <CategoryIcon category={category} size={20} className="text-white shrink-0 mr-1.5" />
        <button type="button" onClick={onToggle} className="flex-1 min-w-0 text-left text-white text-[16px] font-semibold leading-[1.4] [overflow-wrap:break-word] hyphens-auto py-1.5">
          {category.name}
        </button>
        <button type="button" onClick={() => onEdit(category)} aria-label={`Edit ${category.name}`} className={`${ICON_BTN} text-secondary`}>
          <Pencil size={19} strokeWidth={1.8} />
        </button>
        {!isProtectedGroup(category) && (
          <button type="button" onClick={() => onDelete(category, children)} aria-label={`Delete ${category.name}`} className={`${ICON_BTN} text-danger`}>
            <Trash2 size={19} strokeWidth={1.8} />
          </button>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={open ? 'Hide sub-categories' : 'Show sub-categories'}
          className={`${ICON_BTN} text-white`}
        >
          <span className="t-acc-chevron">
            <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 6.5L8 10.5L12 6.5" />
            </svg>
          </span>
        </button>
      </div>

      <div className="t-acc-panel" id={panelId}>
        <div className="t-acc-panel-inner" inert={!open}>
          {children.length === 0 ? (
            <p className="text-secondary text-[14px] pl-10 pr-3 pt-1 pb-1">No sub-categories yet.</p>
          ) : (
            <Reorder.Group axis="y" values={children.map((c) => c.id)} onReorder={onChildReorder}>
              {children.map((c) => (
                <ChildRow key={c.id} category={c} onEdit={() => onEdit(c)} onDelete={() => onDelete(c, [])} onDragEnd={onChildDragEnd} />
              ))}
            </Reorder.Group>
          )}
          <button
            type="button"
            onClick={onAdd}
            aria-label={`Add sub-category to ${category.name}`}
            className="ml-7 min-[22.5em]:ml-9 mt-1 mb-2 h-11 pl-3 pr-4 rounded-[22px] bg-[var(--f-edf3ef,#edf3ef)] inline-flex items-center gap-2 text-white text-[14px] font-semibold transition-transform duration-[var(--duration-quick)] ease-smooth-out active:scale-[0.97]"
          >
            <Plus size={18} strokeWidth={2} /> Add sub-category
          </button>
        </div>
      </div>
    </Reorder.Item>
  )
}

function ChildRow({ category, onEdit, onDelete, onDragEnd }: { category: Category; onEdit: () => void; onDelete: () => void; onDragEnd: () => void }) {
  const controls = useDragControls()
  return (
    <Reorder.Item
      value={category.id}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDragEnd}
      whileDrag={{ scale: 1.02, zIndex: 10 }}
      className="relative bg-card flex items-center gap-2.5 min-h-[46px] rounded-2xl"
    >
      <button
        type="button"
        aria-label={`Drag ${category.name} to reorder`}
        onPointerDown={(e) => controls.start(e)}
        className="w-7 min-[22.5em]:w-8 h-11 mr-1 min-[22.5em]:mr-3 rounded-xl flex items-center justify-center text-[var(--i-7a847e,#7a847e)] shrink-0 cursor-grab active:cursor-grabbing touch-none"
      >
        <GripVertical size={18} strokeWidth={1.8} />
      </button>
      <CategoryIcon category={category} size={19} className="text-white shrink-0" />
      <span className="flex-1 min-w-0 text-white text-[15px] font-medium leading-[1.4] [overflow-wrap:break-word] hyphens-auto">{category.name}</span>
      <button type="button" onClick={onEdit} aria-label={`Edit ${category.name}`} className={`${ICON_BTN} text-secondary`}>
        <Pencil size={18} strokeWidth={1.8} />
      </button>
      <button type="button" onClick={onDelete} aria-label={`Delete ${category.name}`} className={`${ICON_BTN} text-danger`}>
        <Trash2 size={18} strokeWidth={1.8} />
      </button>
    </Reorder.Item>
  )
}
